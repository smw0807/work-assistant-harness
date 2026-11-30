import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, link, lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { prepareSlackAppTokenDirectory, SlackAppTokenStore } from '../src/adapters/slack-app-token-store.js';
import { HarnessError } from '../src/domain/errors.js';

const seed = { accessToken: 'fixture-original-access', refreshToken: 'fixture-original-refresh' };
const rotated = { accessToken: 'fixture-new-access', refreshToken: 'fixture-new-refresh', expiresAt: 4_000_000_000_000 };
const temporary = async (context: TestContext): Promise<string> => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'slack-token-store-')));
  context.after(() => rm(root, { recursive: true, force: true }));
  return root;
};

test('동시에 시작한 두 수신기는 한 번만 교환하고 재시작 후에도 최신 토큰 쌍을 읽는다', async context => {
  const directory = await prepareSlackAppTokenDirectory(join(await temporary(context), 'credentials'));
  const store = () => new SlackAppTokenStore(directory, 'fixture-client', seed);
  let exchanges = 0;
  const exchange = () => store().update(async current => {
    if (current.expiresAt) return current;
    assert.deepEqual(current, seed);
    exchanges++;
    await delay(100);
    return rotated;
  });
  assert.deepEqual(await Promise.all([exchange(), exchange()]), [rotated, rotated]);
  assert.equal(exchanges, 1);
  assert.deepEqual(await store().update(async current => current), rotated);
  assert.equal((await lstat(directory)).mode & 0o777, 0o700);
  const database = join(directory, 'slack-app-tokens.sqlite');
  assert.equal((await lstat(database)).mode & 0o777, 0o600);
  const bytes = await readFile(database);
  assert.equal(bytes.includes(seed.refreshToken), false);
});

test('같은 인증 디렉터리에서 다른 앱 또는 새 초기 refresh token을 독립적으로 시작한다', async context => {
  const directory = await prepareSlackAppTokenDirectory(join(await temporary(context), 'credentials'));
  await new SlackAppTokenStore(directory, 'first-client', seed).update(async () => rotated);
  for (const [client, refreshToken] of [['other-client', seed.refreshToken], ['first-client', 'other-refresh']] as const) {
    const fresh = { ...seed, refreshToken };
    assert.deepEqual(await new SlackAppTokenStore(directory, client, fresh).update(async current => current), fresh);
  }
  const store = new SlackAppTokenStore(directory, 'first-client', seed);
  await assert.rejects(store.update(async () => { throw new HarnessError('SLACK_APP_TOKEN_REFRESH_FAILED'); }),
    { code: 'SLACK_APP_TOKEN_REFRESH_FAILED' });
  await assert.rejects(store.update(async () => ({ ...rotated, expiresAt: -1 })), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
  assert.deepEqual(await store.update(async current => current), rotated);
});

test('쓰기 권한을 인증 디렉터리로 제한한 별도 프로세스 둘이 하나의 초기 토큰을 공유한다', async context => {
  const directory = await prepareSlackAppTokenDirectory(join(await temporary(context), 'credentials'));
  const moduleUrl = new URL('../src/adapters/slack-app-token-store.js', import.meta.url).href;
  const script = `
    import { SlackAppTokenStore } from ${JSON.stringify(moduleUrl)};
    import { setTimeout as delay } from 'node:timers/promises';
    const seed = { accessToken: 'fixture-access', refreshToken: 'fixture-refresh' };
    const store = new SlackAppTokenStore(process.argv[1], 'fixture-client', seed);
    let exchanged = false;
    await store.update(async current => {
      if (current.expiresAt) return current;
      exchanged = true;
      await delay(100);
      return { accessToken: 'fixture-next-access', refreshToken: 'fixture-next-refresh', expiresAt: 10000 };
    });
    console.log(exchanged ? 'exchanged' : 'reused');`;
  const run = () => promisify(execFile)(process.execPath, ['--permission', `--allow-fs-read=${resolve('.')}`,
    `--allow-fs-read=${directory}`, `--allow-fs-write=${directory}`, '--input-type=module', '--eval', script, directory],
  { env: {}, timeout: 8000, encoding: 'utf8' });
  const results = await Promise.all([run(), run()]);
  assert.deepEqual(results.map(result => result.stdout.trim()).sort(), ['exchanged', 'reused']);
});

test('느슨한 권한, 경유 symlink, 데이터베이스와 저널의 링크는 자격증명을 교환하기 전에 거부한다', async context => {
  const root = await temporary(context);
  const directory = await prepareSlackAppTokenDirectory(join(root, 'credentials'));
  await chmod(directory, 0o755);
  await assert.rejects(prepareSlackAppTokenDirectory(directory), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
  await chmod(directory, 0o700);
  const alias = join(root, 'alias');
  await symlink(directory, alias);
  await assert.rejects(prepareSlackAppTokenDirectory(join(alias, 'nested')), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
  assert.equal(await lstat(join(directory, 'nested')).catch(() => null), null);
  const other = join(root, 'untouched');
  await writeFile(other, 'fixture', { mode: 0o600 });
  const database = join(directory, 'slack-app-tokens.sqlite');
  const store = new SlackAppTokenStore(directory, 'client', seed);
  let exchanges = 0;
  const exchange = async () => { exchanges++; return rotated; };
  for (const path of [database, database + '-journal', database + '-wal', database + '-shm']) {
    await symlink(other, path);
    await assert.rejects(store.update(exchange), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
    await rm(path);
  }
  await link(other, database);
  await assert.rejects(store.update(exchange), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
  await rm(database);
  await mkdir(database, { mode: 0o700 });
  await assert.rejects(store.update(exchange), { code: 'SLACK_APP_TOKEN_STORE_FAILED' });
  assert.equal(exchanges, 0);
  assert.equal(await readFile(other, 'utf8'), 'fixture');
});
