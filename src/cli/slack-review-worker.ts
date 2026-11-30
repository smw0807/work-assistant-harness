import { createSlackReviewReader } from '../adapters/slack-review-data.js';
import { HarnessError } from '../domain/errors.js';
import { parseSlackReceiverConfig } from '../policy/slack-ingestion.js';
import { startSlackReviewServer } from './slack-review-server.js';

const run = async (): Promise<void> => {
  const { dataDirectory, config } = JSON.parse(process.argv[2] ?? '{}');
  const permissions = process.permission;
  if (!process.connected || typeof dataDirectory !== 'string' || !permissions || !permissions.has('net')
    || permissions.has('fs.write', dataDirectory) || permissions.has('child') || permissions.has('worker')
    || permissions.has('addons') || permissions.has('inspector') || permissions.has('wasi')) {
    throw new HarnessError('SLACK_REVIEW_UNSAFE_WORKER');
  }
  const stopped = new Promise<void>(resolve => {
    process.once('disconnect', resolve);
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
  });
  const server = await startSlackReviewServer(createSlackReviewReader(dataDirectory, parseSlackReceiverConfig(config)));
  try {
    if (process.connected) process.stdout.write(`멘션 검토 화면  ${server.url}\n`);
    await stopped;
  } finally {
    await server.close();
    if (process.connected) process.disconnect?.();
  }
};

run().catch(() => {
  process.stderr.write('SLACK_REVIEW_START_FAILED\n');
  if (process.connected) process.disconnect?.();
  process.exitCode = 1;
});
