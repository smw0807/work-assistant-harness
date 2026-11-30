import { setTimeout as delay } from 'node:timers/promises';
import { HarnessError } from '../domain/errors.js';
import { readSlackJson } from './slack-read-client.js';

export interface SlackAppRotationState {
  accessToken: string;
  refreshToken: string;
  /** Unix epoch milliseconds, absent for the initial pair supplied by the operator. */
  expiresAt?: number;
}

export interface SlackAppTokenStore {
  /** Reads the latest pair under a lock and commits the result before resolving. */
  update(choose: (current: SlackAppRotationState) => Promise<SlackAppRotationState>): Promise<SlackAppRotationState>;
}

interface RotationDependencies {
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  sleep?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

const refreshAheadMs = 5 * 60_000;
const retryDelayMs = 60_000;
const unknownOutcome = 'SLACK_APP_REFRESH_OUTCOME_UNKNOWN';
const rejected = 'SLACK_APP_REFRESH_REJECTED';
const rateLimited = 'SLACK_APP_REFRESH_RATE_LIMITED';

const isIssuedToken = (value: unknown, prefix: string): value is string =>
  typeof value === 'string' && value.length > prefix.length && value.length <= 4096 && value.startsWith(prefix)
  && /^[A-Za-z0-9._~+/=-]+$/u.test(value);

export class SlackAppTokenRotation {
  private readonly fetch: typeof globalThis.fetch;
  private readonly now: () => number;
  private readonly sleep: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  private queue: Promise<void> = Promise.resolve();
  private blocked: { token: string; code: string } | undefined;
  private pendingCommit: { previous: string; issued: SlackAppRotationState } | undefined;
  private retryAt = 0;

  constructor(private readonly store: SlackAppTokenStore, private readonly credentials: { clientId: string; clientSecret: string },
    dependencies: RotationDependencies = {}) {
    if (![credentials.clientId, credentials.clientSecret].every(value => typeof value === 'string' && value.length > 0
      && value.length <= 4096 && !/\s|\0/u.test(value))) throw new HarnessError('SLACK_APP_REFRESH_INVALID_CONFIG');
    this.fetch = dependencies.fetch ?? globalThis.fetch;
    this.now = dependencies.now ?? Date.now;
    this.sleep = dependencies.sleep ?? (async (milliseconds, signal) => { await delay(milliseconds, undefined, { signal }); });
  }

  async accessToken(signal?: AbortSignal, rejectedToken?: string): Promise<string> {
    for (;;) {
      try {
        return (await this.current(signal, rejectedToken, true)).accessToken;
      } catch (error) {
        if (!signal || !(error instanceof HarnessError) || error.code !== rateLimited) throw error;
        // Waiting for Slack's rate limit is not a failed socket connection attempt.
        try { await this.sleep(Math.min(2_147_483_647, Math.max(1000, this.retryAt - this.now())), signal); } catch {
          throw new HarnessError(signal.aborted ? 'SLACK_REQUEST_CANCELLED' : 'SLACK_APP_REFRESH_SCHEDULE_FAILED');
        }
      }
    }
  }

  /** Finish any exchange and commit already in progress before terminating the receiver. */
  waitForIdle(): Promise<void> {
    return this.queue;
  }

  /** An open Socket Mode connection may not ask for another URL before the access token expires. */
  async maintain(signal: AbortSignal, onError: (code: string) => void): Promise<void> {
    while (!signal.aborted) {
      let waitMs: number;
      try {
        const current = await this.current(signal);
        waitMs = Math.max(1000, current.expiresAt! - this.now() - refreshAheadMs);
      } catch (error) {
        if (signal.aborted) return;
        const code = error instanceof HarnessError ? error.code : 'SLACK_APP_TOKEN_STORE_FAILED';
        onError(code);
        if (code === rejected || code === unknownOutcome || code === 'SLACK_APP_REFRESH_INVALID_CONFIG') return;
        waitMs = Math.max(retryDelayMs, this.retryAt - this.now());
      }
      try { await this.sleep(Math.min(waitMs, 2_147_483_647), signal); } catch {
        if (signal.aborted) return;
        throw new HarnessError('SLACK_APP_REFRESH_SCHEDULE_FAILED');
      }
    }
  }

  private current(signal?: AbortSignal, rejectedToken?: string, useUnexpiredOnRateLimit = false): Promise<SlackAppRotationState> {
    // Serialize scheduler and socket reopens before they contend for the cross-process store.
    const result = this.queue.then(async () => {
      if (signal?.aborted) throw new HarnessError('SLACK_REQUEST_CANCELLED');
      const committed = await this.store.update(async current => {
        if (signal?.aborted) throw new HarnessError('SLACK_REQUEST_CANCELLED');
        if (this.pendingCommit?.previous === current.refreshToken) return this.pendingCommit.issued;
        if (current.expiresAt !== undefined && current.expiresAt > this.now() + refreshAheadMs
          && current.accessToken !== rejectedToken) return current;
        if (this.blocked?.token === current.refreshToken) throw new HarnessError(this.blocked.code);
        try {
          if (this.now() < this.retryAt) throw new HarnessError(rateLimited);
          const issued = await this.exchange(current.refreshToken);
          // If persistence fails after a successful exchange, retry the local commit without redeeming twice.
          this.pendingCommit = { previous: current.refreshToken, issued };
          return issued;
        } catch (error) {
          const code = error instanceof HarnessError && (error.code === rejected || error.code === rateLimited)
            ? error.code : unknownOutcome;
          if (code === rateLimited && useUnexpiredOnRateLimit && current.accessToken !== rejectedToken
            && current.expiresAt !== undefined && current.expiresAt > this.now()) return current;
          if (code !== rateLimited) this.blocked = { token: current.refreshToken, code };
          throw new HarnessError(code);
        }
      });
      this.pendingCommit = undefined;
      return committed;
    });
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async exchange(refreshToken: string): Promise<SlackAppRotationState> {
    const issuedAt = this.now();
    // After dispatch the refresh token may already be spent. Finish reading and persisting on graceful shutdown.
    const response = await this.fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken,
        client_id: this.credentials.clientId, client_secret: this.credentials.clientSecret }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'));
        this.retryAt = issuedAt + (seconds > 0 && Number.isSafeInteger(issuedAt + seconds * 1000) ? seconds * 1000 : retryDelayMs);
        throw new HarnessError(rateLimited);
      }
      throw new HarnessError(unknownOutcome);
    }
    const payload = await readSlackJson(response, 16_384).catch(() => { throw new HarnessError(unknownOutcome); });
    if (payload.ok === false) {
      if (payload.error === 'ratelimited') {
        this.retryAt = issuedAt + retryDelayMs;
        throw new HarnessError(rateLimited);
      }
      throw new HarnessError(rejected);
    }
    const seconds = payload.expires_in;
    if (payload.ok !== true || payload.token_type !== 'app_level'
      || !isIssuedToken(payload.access_token, 'xoxe.xapp-') || !isIssuedToken(payload.refresh_token, 'xoxe-')
      || payload.refresh_token === refreshToken || typeof seconds !== 'number' || !Number.isSafeInteger(seconds)
      || seconds <= 0 || !Number.isSafeInteger(issuedAt + seconds * 1000)) throw new HarnessError(unknownOutcome);
    return { accessToken: payload.access_token, refreshToken: payload.refresh_token, expiresAt: issuedAt + seconds * 1000 };
  }
}
