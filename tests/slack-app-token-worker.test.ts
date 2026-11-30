import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { prepareSlackAppTokenDirectory } from '../src/adapters/slack-app-token-store.js';
import type { SlackWorkerOptions } from '../src/cli/slack.js';

test('수신기가 시작할 때 교환한 토큰으로 소켓을 열고, 재시작하면 저장한 값으로 다시 연결한다', async context => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'slack-rotation-worker-')));
  context.after(() => rm(root, { recursive: true, force: true }));
  const sourceRoot = resolve('.');
  const dataDirectory = join(root, 'data');
  await mkdir(dataDirectory, { mode: 0o700 });
  const appTokenDirectory = await prepareSlackAppTokenDirectory(join(root, 'credentials'));
  const options: SlackWorkerOptions = { command: 'slack-listen', sourceRoot, dataDirectory, appTokenDirectory,
    eventsPath: '', channelId: '', messageTs: '', config: { workspaceId: 'TTEST', targetUserId: 'UOWNER',
      channelIds: ['CTEST'], retentionHours: 24, maxPending: 100, liveReadEnabled: true,
      thread: { maxMessages: 200, maxPages: 20, maxBytes: 65_536 } } };
  const env = { SLACK_APP_TOKEN: 'xoxe.xapp-fixture-seed', SLACK_APP_REFRESH_TOKEN: 'xoxe-fixture-seed',
    SLACK_WEB_TOKEN: 'fixture-web', SLACK_CLIENT_ID: 'fixture-client', SLACK_CLIENT_SECRET: 'fixture-secret' };
  const accessToken = 'xoxe.xapp-fixture-issued', refreshToken = 'xoxe-fixture-issued';
  const preload = join(root, 'fake-slack.mjs');
  await writeFile(preload, `
    globalThis.fetch = async (url, init) => {
      const authorization = new Headers(init.headers).get('authorization');
      if (url === 'https://slack.com/api/auth.test' && authorization === 'Bearer fixture-web') {
        return Response.json({ ok: true, team_id: 'TTEST' });
      }
      if (url === 'https://slack.com/api/oauth.v2.access' && init.method === 'POST'
        && init.body.get('grant_type') === 'refresh_token' && init.body.get('refresh_token') === 'xoxe-fixture-seed'
        && init.body.get('client_id') === 'fixture-client' && init.body.get('client_secret') === 'fixture-secret') {
        console.log('mock-oauth-exchange');
        return Response.json({ ok: true, token_type: 'app_level', access_token: ${JSON.stringify(accessToken)},
          refresh_token: ${JSON.stringify(refreshToken)}, expires_in: 43200 });
      }
      if (url === 'https://slack.com/api/apps.connections.open' && authorization === ${JSON.stringify('Bearer ' + accessToken)}) {
        return Response.json({ ok: true, url: 'wss://wss.slack.com/fixture' });
      }
      throw new Error('UNEXPECTED_FIXTURE_REQUEST');
    };
    globalThis.WebSocket = class extends EventTarget {
      readyState = 1;
      constructor(url) {
        super();
        if (url !== 'wss://wss.slack.com/fixture') throw new Error('UNEXPECTED_FIXTURE_SOCKET');
        setImmediate(() => process.emit('SIGTERM'));
      }
      close() {}
    };
  `, { mode: 0o600 });
  for (const expectedExchanges of [1, 0]) {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, ['--permission', '--allow-net',
      `--allow-fs-read=${sourceRoot}`, `--allow-fs-read=${preload}`, `--allow-fs-read=${dataDirectory}`,
      `--allow-fs-write=${dataDirectory}`, `--allow-fs-read=${appTokenDirectory}`, `--allow-fs-write=${appTokenDirectory}`,
      '--import', pathToFileURL(preload).href, join(sourceRoot, 'dist/src/cli/slack-worker.js'), JSON.stringify(options)],
    { env, encoding: 'utf8', timeout: 15_000, killSignal: 'SIGKILL' });
    assert.equal(stdout.split('\n').filter(line => line === 'mock-oauth-exchange').length, expectedExchanges);
    assert.match(stdout, /SLACK_SOCKET_CONNECTED/u);
    for (const value of [...Object.values(env), accessToken, refreshToken]) assert.ok(!(stdout + stderr).includes(value));
  }
});
