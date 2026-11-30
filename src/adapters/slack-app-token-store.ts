import { createHash } from 'node:crypto';
import { closeSync, constants, lstatSync, openSync, realpathSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { HarnessError } from '../domain/errors.js';
import type { SlackAppRotationState, SlackAppTokenStore as RotationStore } from './slack-app-token-rotation.js';

const storeError = (): HarnessError => new HarnessError('SLACK_APP_TOKEN_STORE_FAILED');
const databaseName = 'slack-app-tokens.sqlite';
const tableSchema = `CREATE TABLE app_tokens (
  seed_hash TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID`;

const checkDirectory = (directory: string): void => {
  const stat = lstatSync(directory);
  if (process.getuid?.() !== stat.uid || !stat.isDirectory() || realpathSync(directory) !== directory
    || (stat.mode & 0o7777) !== 0o700) throw storeError();
};

const checkFiles = (path: string): void => {
  // A rollback journal can survive an interrupted transaction and must have the same protection.
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    const stat = lstatSync(path + suffix, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.uid !== process.getuid?.() || stat.nlink !== 1
      || (stat.mode & 0o7777) !== 0o600)) throw storeError();
  }
};

/** Only the parent creates directories. The receiver is granted access to this directory alone. */
export const prepareSlackAppTokenDirectory = async (directory: string): Promise<string> => {
  try {
    if (!isAbsolute(directory) || resolve(directory) !== directory) throw storeError();
    let existing = directory;
    while (!lstatSync(existing, { throwIfNoEntry: false })) existing = dirname(existing);
    if (realpathSync(existing) !== existing) throw storeError();
    await mkdir(directory, { recursive: true, mode: 0o700 });
    checkDirectory(directory);
    checkFiles(join(directory, databaseName));
    return directory;
  } catch { throw storeError(); }
};

const openStore = (directory: string): DatabaseSync => {
  checkDirectory(directory);
  const path = join(directory, databaseName);
  checkFiles(path);
  try {
    // SQLite ordinarily uses the process umask. Create the file privately even for library callers.
    closeSync(openSync(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600));
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw storeError();
  }
  checkFiles(path);
  return new DatabaseSync(path, { timeout: 0, defensive: true, allowExtension: false,
    enableDoubleQuotedStringLiterals: false, limits: { attach: 0, length: 65_536 } });
};

const beginRotation = async (database: DatabaseSync): Promise<void> => {
  const deadline = performance.now() + 15_000;
  for (;;) {
    try {
      database.exec('PRAGMA synchronous = FULL; PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON; BEGIN IMMEDIATE');
      return;
    } catch (error) {
      const code = error instanceof Error && 'errcode' in error ? error.errcode : undefined;
      if (typeof code !== 'number' || ![5, 6].includes(code & 0xff)) throw storeError();
      if (performance.now() >= deadline) throw new HarnessError('SLACK_APP_TOKEN_STORE_BUSY');
      await delay(50);
    }
  }
};

const checkSchema = (database: DatabaseSync): void => {
  const objects = database.prepare('SELECT type, name, sql FROM sqlite_schema LIMIT 2').all();
  if (objects.length === 0) database.exec(tableSchema);
  else if (objects.length !== 1 || objects[0]?.type !== 'table' || objects[0].name !== 'app_tokens'
    || objects[0].sql !== tableSchema) throw storeError();
};

const validToken = (value: unknown): value is string => typeof value === 'string' && /^[!-~]{1,4096}$/u.test(value);
const validExpiry = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

/** Serialize the Slack exchange and publication of its new pair across all listeners using this seed. */
export class SlackAppTokenStore implements RotationStore {
  private readonly seedHash: string;
  private readonly seed: SlackAppRotationState;

  constructor(private readonly directory: string, clientId: string, seed: { accessToken: string; refreshToken: string }) {
    if (!validToken(clientId) || !validToken(seed.accessToken) || !validToken(seed.refreshToken)) throw storeError();
    this.seedHash = createHash('sha256').update(JSON.stringify([clientId, seed.refreshToken])).digest('hex');
    this.seed = { accessToken: seed.accessToken, refreshToken: seed.refreshToken };
  }

  async update(choose: (current: SlackAppRotationState) => Promise<SlackAppRotationState>): Promise<SlackAppRotationState> {
    let database: DatabaseSync | undefined;
    try {
      database = openStore(this.directory);
      await beginRotation(database);
      checkSchema(database);
      const row = database.prepare('SELECT access_token, refresh_token, expires_at FROM app_tokens WHERE seed_hash = ?').get(this.seedHash);
      let current = this.seed;
      if (row) {
        if (!validToken(row.access_token) || !validToken(row.refresh_token) || !validExpiry(row.expires_at)) throw storeError();
        current = { accessToken: row.access_token, refreshToken: row.refresh_token, expiresAt: row.expires_at };
      }
      const next = await choose({ ...current });
      if (next.accessToken !== current.accessToken || next.refreshToken !== current.refreshToken || next.expiresAt !== current.expiresAt) {
        if (!validToken(next.accessToken) || !validToken(next.refreshToken) || !validExpiry(next.expiresAt)) throw storeError();
        database.prepare('INSERT OR REPLACE INTO app_tokens (seed_hash, access_token, refresh_token, expires_at) VALUES (?, ?, ?, ?)')
          .run(this.seedHash, next.accessToken, next.refreshToken, next.expiresAt);
      }
      checkDirectory(this.directory);
      checkFiles(join(this.directory, databaseName));
      database.exec('COMMIT');
      return next;
    } catch (error) {
      if (error instanceof HarnessError && /^SLACK_[A-Z0-9_]{1,80}$/u.test(error.code)) throw error;
      throw storeError();
    } finally {
      // Closing with an active transaction rolls it back and releases the cross-process lock.
      database?.close();
    }
  }
}
