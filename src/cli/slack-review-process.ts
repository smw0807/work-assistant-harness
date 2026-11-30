import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { SlackReceiverConfig } from '../domain/slack.js';
import { safeReadFlag } from './runtime.js';

/** 수신기와 별도로 실행해 웹 요청에 Slack 토큰·모델 설정·쓰기 권한을 전달하지 않는다. */
export const launchSlackReview = (
  executable: string, sourceRoot: string, dataDirectory: string, config: SlackReceiverConfig,
): (() => Promise<void>) => {
  const compiled = join(sourceRoot, 'dist', 'src');
  const child = spawn(executable, [
    '--permission', '--allow-net', safeReadFlag(compiled), safeReadFlag(join(sourceRoot, 'package.json')),
    safeReadFlag(join(sourceRoot, 'node_modules')), safeReadFlag(join(sourceRoot, 'src', 'web', 'slack-review')),
    safeReadFlag(dataDirectory), join(compiled, 'cli', 'slack-review-worker.js'), JSON.stringify({ dataDirectory, config }),
  ], { cwd: sourceRoot, env: { LANG: 'C.UTF-8', TZ: 'UTC' }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });

  let stopping = false;
  const closed = new Promise<void>(resolve => {
    child.once('error', () => { /* close 이벤트에서 오류를 한 번만 표시한다. */ });
    child.once('close', () => {
      if (!stopping) process.stderr.write('로컬 검토 화면이 종료되었습니다. 멘션 수신은 계속됩니다.\n');
      resolve();
    });
  });
  return async () => {
    stopping = true;
    if (child.connected) child.disconnect();
    await closed;
  };
};
