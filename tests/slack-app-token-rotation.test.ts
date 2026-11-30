import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SlackAppTokenRotation, type SlackAppRotationState, type SlackAppTokenStore } from '../src/adapters/slack-app-token-rotation.js';
import { HarnessError } from '../src/domain/errors.js';

const credentials = { clientId: 'fixture-id', clientSecret: 'fixture-secret' };
const pair = (generation: number) => ({
  accessToken: `xoxe.xapp-fixture-${generation}`, refreshToken: `xoxe-fixture-${generation}`,
});
const response = (generation: number) => ({
  ok: true, token_type: 'app_level', access_token: pair(generation).accessToken,
  refresh_token: pair(generation).refreshToken, expires_in: 43_200,
});
const hasCode = (expected: string) => (error: unknown) => error instanceof HarnessError && error.code === expected;

class MemoryStore implements SlackAppTokenStore {
  state: SlackAppRotationState = pair(0);
  failNextCommit = false;

  async update(choose: (current: SlackAppRotationState) => Promise<SlackAppRotationState>): Promise<SlackAppRotationState> {
    const next = await choose(this.state);
    if (this.failNextCommit) {
      this.failNextCommit = false;
      throw new HarnessError('SLACK_APP_TOKEN_STORE_FAILED');
    }
    this.state = next;
    return next;
  }
}

test('만료가 없으면 최초 한 번만 교환하고 재시작·동시 연결은 저장된 값에서 이어간다', async () => {
  const store = new MemoryStore();
  let now = 1_000_000, calls = 0;
  const dependencies = { now: () => now, fetch: async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(input), 'https://slack.com/api/oauth.v2.access');
    assert.equal(init?.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    assert.ok(init.body instanceof URLSearchParams);
    assert.deepEqual(Object.fromEntries(init.body), { grant_type: 'refresh_token', refresh_token: pair(calls).refreshToken,
      client_id: credentials.clientId, client_secret: credentials.clientSecret });
    return Response.json(response(++calls));
  } };
  const first = new SlackAppTokenRotation(store, credentials, dependencies);
  assert.deepEqual(await Promise.all([first.accessToken(), first.accessToken()]), [pair(1).accessToken, pair(1).accessToken]);
  const expiresAt = now + 43_200_000;
  assert.deepEqual(store.state, { ...pair(1), expiresAt });
  const restarted = new SlackAppTokenRotation(store, credentials, dependencies);
  now = expiresAt - 300_001;
  assert.equal(await restarted.accessToken(), pair(1).accessToken);
  assert.equal(calls, 1);
  now++;
  assert.equal(await restarted.accessToken(), pair(2).accessToken);
  assert.equal(await restarted.accessToken(undefined, pair(1).accessToken), pair(2).accessToken);
  assert.equal(await restarted.accessToken(undefined, pair(2).accessToken), pair(3).accessToken);
  assert.equal(calls, 3);
});

test('오래 열린 소켓도 만료 5분 전에 갱신하며 정상 종료 중 발급 응답은 저장한다', async () => {
  const store = new MemoryStore(), controller = new AbortController();
  const waits: number[] = [];
  let now = 1_000_000, calls = 0;
  const provider = new SlackAppTokenRotation(store, credentials, {
    now: () => now,
    fetch: async () => {
      calls++;
      if (calls === 2) controller.abort();
      return Response.json(response(calls));
    },
    sleep: async (milliseconds, signal) => {
      if (signal.aborted) throw new Error();
      waits.push(milliseconds);
      now += milliseconds;
    },
  });
  await Promise.all([provider.accessToken(), provider.maintain(controller.signal, () => assert.fail())]);
  assert.equal(calls, 2);
  assert.deepEqual(waits, [42_900_000]);
  assert.deepEqual(store.state, { ...pair(2), expiresAt: now + 43_200_000 });
  await assert.rejects(provider.accessToken(controller.signal), hasCode('SLACK_REQUEST_CANCELLED'));
  assert.equal(calls, 2);
});

test('성공 응답 뒤 저장이 실패해도 같은 refresh token을 다시 보내지 않는다', async () => {
  const store = new MemoryStore();
  store.failNextCommit = true;
  let calls = 0;
  const provider = new SlackAppTokenRotation(store, credentials, { fetch: async () => Response.json(response(++calls)) });
  await assert.rejects(provider.accessToken(), hasCode('SLACK_APP_TOKEN_STORE_FAILED'));
  assert.deepEqual(store.state, pair(0));
  assert.equal(await provider.accessToken(), pair(1).accessToken);
  assert.equal(calls, 1);
  assert.equal(store.state.refreshToken, pair(1).refreshToken);
});

test('거절·불확실한 응답은 원문 없이 보고하고 동일 refresh token을 반복 전송하지 않는다', async () => {
  const good = response(1), unknown = 'SLACK_APP_REFRESH_OUTCOME_UNKNOWN';
  const cases = [
    { code: 'SLACK_APP_REFRESH_REJECTED', send: () => Response.json({ ok: false, error: credentials.clientSecret }) },
    { code: unknown, send: () => { throw new Error(credentials.clientSecret); } },
    { code: unknown, send: () => new Response('', { status: 503 }) },
    { code: unknown, send: () => new Response('{') },
    { code: unknown, send: () => new Response(' '.repeat(16_385)) },
    { code: unknown, send: () => Response.json({ ...good, token_type: 'bot' }) },
    { code: unknown, send: () => Response.json({ ...good, refresh_token: null }) },
    { code: unknown, send: () => Response.json({ ...good, refresh_token: pair(0).refreshToken }) },
    { code: unknown, send: () => Response.json({ ...good, access_token: 'xoxb-fixture' }) },
    { code: unknown, send: () => Response.json({ ...good, expires_in: 0 }) },
  ];
  for (const { code, send } of cases) {
    const store = new MemoryStore(), diagnostics: string[] = [];
    let calls = 0;
    const provider = new SlackAppTokenRotation(store, credentials, { fetch: async () => { calls++; return send(); } });
    await provider.maintain(new AbortController().signal, message => diagnostics.push(message));
    await assert.rejects(provider.accessToken(), hasCode(code));
    assert.deepEqual(diagnostics, [code]);
    assert.equal(calls, 1);
    assert.deepEqual(store.state, pair(0));
  }
});

test('429는 Retry-After까지 재전송을 미루고 만료 갱신을 재개한다', async () => {
  const store = new MemoryStore(), controller = new AbortController();
  const diagnostics: string[] = [], waits: number[] = [];
  let calls = 0, now = 1_000_000;
  const provider = new SlackAppTokenRotation(store, credentials, {
    now: () => now,
    fetch: async () => ++calls === 1 ? new Response('', { status: 429, headers: { 'retry-after': '90' } }) : Response.json(response(1)),
    sleep: async milliseconds => {
      waits.push(milliseconds);
      now += milliseconds;
      if (calls === 2) controller.abort();
    },
  });
  await provider.maintain(controller.signal, code => diagnostics.push(code));
  assert.deepEqual(diagnostics, ['SLACK_APP_REFRESH_RATE_LIMITED']);
  assert.deepEqual(waits, [90_000, 42_900_000]);
  assert.equal(calls, 2);
});

test('첫 소켓 연결이 속도 제한으로 재연결 횟수를 소진하지 않고 대기 중 종료 요청을 따른다', async () => {
  for (const stop of [false, true]) {
    const controller = new AbortController();
    let now = 1_000_000, calls = 0;
    const provider = new SlackAppTokenRotation(new MemoryStore(), credentials, {
      now: () => now,
      fetch: async () => ++calls === 1 ? new Response('', { status: 429, headers: { 'retry-after': '90' } }) : Response.json(response(1)),
      sleep: async milliseconds => {
        assert.equal(milliseconds, 90_000);
        if (stop) { controller.abort(); throw new Error(); }
        now += milliseconds;
      },
    });
    const opening = provider.accessToken(controller.signal);
    if (stop) await assert.rejects(opening, hasCode('SLACK_REQUEST_CANCELLED'));
    else assert.equal(await opening, pair(1).accessToken);
    assert.equal(calls, stop ? 1 : 2);
  }
});

test('조기 갱신이 429라면 아직 유효한 액세스 토큰으로 소켓을 열 수 있다', async () => {
  const store = new MemoryStore(), now = 1_000_000;
  store.state = { ...pair(1), expiresAt: now + 120_000 };
  let calls = 0;
  const provider = new SlackAppTokenRotation(store, credentials, { now: () => now, fetch: async () => {
    calls++;
    return new Response('', { status: 429, headers: { 'retry-after': '90' } });
  } });
  assert.equal(await provider.accessToken(), pair(1).accessToken);
  assert.equal(await provider.accessToken(), pair(1).accessToken);
  await assert.rejects(provider.accessToken(undefined, pair(1).accessToken), hasCode('SLACK_APP_REFRESH_RATE_LIMITED'));
  assert.equal(calls, 1);
});

test('종료 대기는 이미 요청한 새 토큰 쌍의 저장이 끝난 뒤에만 완료된다', async () => {
  const store = new MemoryStore(), controller = new AbortController();
  let markStarted!: () => void, sendReply!: (response: Response) => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  const reply = new Promise<Response>(resolve => { sendReply = resolve; });
  const provider = new SlackAppTokenRotation(store, credentials, {
    fetch: async () => { markStarted(); return reply; },
  });
  const request = provider.accessToken(controller.signal);
  await started;
  controller.abort();
  let idle = false;
  const drained = provider.waitForIdle().then(() => { idle = true; });
  await Promise.resolve();
  assert.equal(idle, false);
  sendReply(Response.json(response(1)));
  await Promise.all([drained, request]);
  assert.equal(store.state.refreshToken, pair(1).refreshToken);
});
