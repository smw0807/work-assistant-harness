import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { SqliteSlackInbox } from '../src/adapters/sqlite-slack-inbox.js';
import { parseSlackEnvironment } from '../src/cli/slack-environment.js';

test('수신 CLI와 함께 읽기 전용 검토 화면이 열리고 수신기 종료와 함께 닫힌다', { timeout: 20_000 }, async context => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'harness-slack-review-cli-')));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const environment = { SLACK_WORKSPACE_ID: 'WDEMO', SLACK_TARGET_USER_ID: 'UOWNER', SLACK_LIST_ID: 'FDEMO',
    SLACK_LIVE_READ_ENABLED: 'true', SLACK_LIST_USER_TOKEN: 'synthetic-local-fixture' };
  const config = parseSlackEnvironment(environment).config;
  const inbox = new SqliteSlackInbox(join(directory, 'tasks.sqlite'), config);
  const instant = Date.now();
  try {
    inbox.applyListSnapshot('FDEMO', [], instant - 1);
    inbox.applyListSnapshot('FDEMO', [{ itemId: 'RecordA', commentId: 'COMMENT01', text: '합성 멘션', mentionsTarget: true }], instant);
  } finally { inbox.close(); }
  // 실제 Slack 수신기만 대체한다. 조회 프로세스는 CLI의 권한과 환경으로 그대로 시작한다.
  const preload = join(directory, 'offline-receiver.mjs');
  await writeFile(preload, `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const spawn = childProcess.spawn;
    childProcess.spawn = (file, args, options) => {
      if (args.some(arg => arg.endsWith('/slack-worker.js'))) {
        return spawn(file, ['-e', 'setInterval(() => {}, 60000)'], options);
      }
      if (!args.some(arg => arg.endsWith('/slack-review-worker.js')) ||
          args.some(arg => arg.includes('synthetic-local-fixture') || arg.startsWith('--allow-fs-write')) ||
          Object.keys(options.env).some(key => key.startsWith('SLACK_'))) throw new Error('Unexpected child');
      return spawn(file, args, options);
    };
    syncBuiltinESMExports();
  `, { mode: 0o600 });
  const child = spawn(process.execPath, ['--import', preload, '--', resolve('dist/src/cli/main.js'),
    'slack-listen', '--env', '--review', '--data-dir', directory], { env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = once(child, 'exit');
  context.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM'); await exited; });
  const lines = createInterface({ input: child.stdout });
  const deadline = setTimeout(() => child.kill('SIGTERM'), 12_000);
  let address: URL | undefined;
  try {
    for await (const line of lines) {
      if (line.startsWith('멘션 검토 화면')) { address = new URL(line.split(/\s+/u).at(-1)!); break; }
    }
  } finally { clearTimeout(deadline); }
  assert.ok(address, '검토 화면 주소가 필요합니다.');
  const headers = { authorization: `Bearer ${address.hash.slice(1)}` };
  const feed = await fetch(new URL('/api/mentions', address), { headers });
  assert.equal(feed.status, 200);
  const { mentions } = await feed.json();
  assert.equal(mentions.length, 1);
  assert.equal(mentions[0].messageTs, 'COMMENT01');
  const detailUrl = new URL('/api/mentions/FDEMO/COMMENT01/RecordA', address);
  const detail = await fetch(detailUrl, { headers });
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).report, null);
  const writer = new SqliteSlackInbox(join(directory, 'tasks.sqlite'), config);
  try {
    writer.applyListSnapshot('FDEMO', [{ itemId: 'RecordB', commentId: 'COMMENT02', text: '후속 합성 멘션', mentionsTarget: true }], Date.now());
  } finally { writer.close(); }
  const updated = await fetch(new URL('/api/mentions', address), { headers });
  assert.deepEqual((await updated.json()).mentions.map((item: { itemId: string }) => item.itemId), ['RecordB']);
  assert.equal((await fetch(detailUrl, { headers })).status, 404);
  child.kill('SIGTERM');
  assert.deepEqual(await exited, [0, null]);
  await assert.rejects(fetch(new URL('/api/mentions', address)));
});
