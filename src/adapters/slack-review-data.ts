import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { HarnessError } from '../domain/errors.js';
import { getSlackListIds, type SlackReceiverConfig } from '../domain/slack.js';
import type { SlackReviewDetail, SlackReviewMention } from '../domain/slack-review.js';
import { hashSlackAnalysisReceiver } from '../policy/slack-analysis.js';
import { containsSensitiveText } from '../policy/redaction.js';
import { runtimePathMetadata } from '../policy/runtime-path.js';
import { isSlackTimestamp } from '../policy/slack-timestamp.js';
import { matchesReportedSource, readSlackAnalysisSourceRow, type SlackAnalysisSourceItem } from './slack-analysis-source.js';
import { hasSlackSourceMigration } from './slack-source-metadata.js';
import { prepareSlackAnalysisReview } from './sqlite-slack-analysis.js';

type Ledger = ReturnType<typeof prepareSlackAnalysisReview>;
type Selection = { sourceId: string; messageTs: string; itemId?: string };
type Receipt = { mention: SlackReviewMention; source: SlackAnalysisSourceItem | null; expiresAt: string };
const invalid = (): never => { throw new HarnessError('SLACK_REVIEW_INVALID_STORAGE'); };
const isSafeId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value) && !containsSensitiveText(value);
const isTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

const openSnapshot = (path: string): DatabaseSync | null => {
  const uid = process.getuid?.();
  const file = runtimePathMetadata(path);
  for (const suffix of ['', '-journal', '-shm', '-wal']) {
    const stat = suffix ? runtimePathMetadata(path + suffix) : file;
    if (stat && (!file || !stat.isFile() || stat.nlink !== 1 || stat.uid !== uid || (stat.mode & 0o7777) !== 0o600)) invalid();
  }
  if (!file) return null;
  // WAL 데이터베이스는 읽기 전용 연결도 공유 메모리 파일을 만들 수 있어 SQLite를 열기 전에 거부한다.
  const descriptor = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(descriptor);
    const versions = Buffer.alloc(2);
    if (stat.ino !== file.ino || stat.dev !== file.dev || readSync(descriptor, versions, 0, 2, 18) !== 2
      || versions[0] !== 1 || versions[1] !== 1) invalid();
  } finally { closeSync(descriptor); }
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false, defensive: true, timeout: 150,
    limits: { attach: 0, length: 1_048_576 } });
  try {
    const current = lstatSync(path);
    if (current.dev !== file.dev || current.ino !== file.ino) invalid();
    db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; BEGIN');
    if (db.prepare('PRAGMA journal_mode').get()?.journal_mode !== 'delete') invalid();
    return db;
  } catch (error) { db.close(); throw error; }
};

const receipts = (db: DatabaseSync, config: SlackReceiverConfig, now: Date, selection?: Selection): Receipt[] => {
  const queries: string[] = [];
  const params: (string | number)[] = [];
  const add = (sql: string, values: (number | string)[]): void => {
    queries.push(sql);
    params.push(...values);
    if (selection) params.push(selection.messageTs);
  };
  const channels = selection?.itemId === undefined ? config.channelIds.filter(id => !selection || id === selection.sourceId) : [];
  const lists = getSlackListIds(config).filter(id => !selection || id === selection.sourceId);
  const placeholders = (ids: readonly string[]) => ids.map(() => '?').join(',');
  if (channels.length) {
    const targetColumn = db.prepare('PRAGMA table_info(slack_requests)').all().some(row => row.name === 'target_id');
    const target = targetColumn ? 'r.target_id' : 'NULL';
    add(`SELECT r.workspace_id, r.channel_id, NULL AS item_id, NULL AS thread_ts, r.message_ts, r.payload,
        r.expires_at, i.received_at
      FROM slack_requests r JOIN slack_inbox i ON i.workspace_id = r.workspace_id AND i.event_id = json_extract(r.payload,'$.eventId')
      WHERE r.workspace_id = ? AND r.channel_id IN (${placeholders(channels)}) AND r.expires_at > ? AND r.payload IS NOT NULL
        AND r.revision = json_extract(r.payload,'$.revision') AND i.channel_id = r.channel_id AND i.message_ts = r.message_ts
        AND (r.deleted = 0 OR json_extract(r.payload,'$.status') = 'INVALIDATED')
        AND (${target} = ? OR (${target} IS NULL AND json_extract(r.payload,'$.receiverHash') = ?))
        ${selection ? 'AND r.message_ts = ?' : ''}`,
    [config.workspaceId, ...channels, now.toISOString(), config.targetUserId, hashSlackAnalysisReceiver(config)]);
  }
  if (lists.length) {
    let listScope = `workspace_id = ? AND target_id = ? AND list_id IN (${placeholders(lists)})`;
    const scope = [config.workspaceId, config.targetUserId, ...lists];
    if (selection?.itemId !== undefined) {
      listScope += ' AND item_id = ?';
      scope.push(selection.itemId);
    }
    add(`SELECT workspace_id, list_id AS channel_id, item_id, thread_ts, message_ts, payload, expires_at, received_at
      FROM slack_list_analysis_requests WHERE ${listScope} AND payload IS NOT NULL AND expires_at > ?
      ${selection ? 'AND message_ts = ?' : ''}`, [...scope, now.toISOString()]);
    add(`SELECT workspace_id, list_id AS channel_id, item_id, NULL AS thread_ts, comment_id AS message_ts, NULL AS payload,
        strftime('%Y-%m-%dT%H:%M:%fZ',expires_at / 1000.0,'unixepoch') AS expires_at,
        strftime('%Y-%m-%dT%H:%M:%fZ',detected_at / 1000.0,'unixepoch') AS received_at
      FROM slack_list_comments c WHERE ${listScope} AND expires_at > ? AND detected_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM slack_list_analysis_requests a WHERE a.workspace_id = c.workspace_id AND a.list_id = c.list_id
          AND a.target_id = c.target_id AND a.item_id = c.item_id AND a.message_ts = c.comment_id AND a.payload IS NOT NULL AND a.expires_at > ?)
        ${selection ? 'AND comment_id = ?' : ''}`, [...scope, now.getTime(), now.toISOString()]);
  }
  if (!queries.length) return [];
  const rows = db.prepare(`SELECT * FROM (${queries.join(' UNION ALL ')})
    ORDER BY received_at DESC, message_ts DESC, channel_id, item_id LIMIT ?`).all(...params, selection ? 2 : 100);
  return rows.map(row => {
    if (!isSafeId(row.channel_id) || (!isSlackTimestamp(row.message_ts) && !isSafeId(row.message_ts))
      || !isTime(row.received_at) || !isTime(row.expires_at) || row.item_id !== null && !isSafeId(row.item_id)) return invalid();
    const source = row.payload === null ? null : readSlackAnalysisSourceRow(row);
    return { source, expiresAt: row.expires_at, mention: { sourceId: row.channel_id, messageTs: row.message_ts,
      ...(row.item_id === null ? { kind: 'channel' as const } : { kind: 'list' as const, itemId: row.item_id }),
      receivedAt: row.received_at, status: source?.request.status ?? 'RECORDED' } };
  });
};

const reviewReceipt = (receipt: Receipt, ledger: Ledger | null, config: SlackReceiverConfig, at: string, withBody: boolean): SlackReviewDetail => {
  const { mention, source } = receipt;
  const request = source?.request;
  const code = request?.failureCode ?? request?.thread?.reason;
  const detail: SlackReviewDetail = { mention, expiresAt: receipt.expiresAt, report: null,
    reason: typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,79}$/u.test(code) && !containsSensitiveText(code) ? code : null };
  if (!request || !ledger || request.status === 'INVALIDATED') return detail;
  const record = ledger.find(request);
  if (!record) return detail;
  detail.expiresAt = record.expiresAt < receipt.expiresAt ? record.expiresAt : receipt.expiresAt;
  if (record.expiresAt <= at) {
    mention.status = 'EXPIRED';
    detail.reason = 'SLACK_ANALYSIS_EXPIRED';
  } else if ((record.status === 'REPORTED' || record.status === 'RUNNING') && !matchesReportedSource(request, record, config)) {
    mention.status = 'INVALIDATED';
    detail.reason = 'SLACK_ANALYSIS_SOURCE_CHANGED';
  } else {
    mention.status = record.status;
    detail.reason = record.failureCode ?? detail.reason;
    if (withBody && record.status === 'REPORTED') detail.report = ledger.report(record);
  }
  return detail;
};

/** 두 로컬 DB를 짧은 읽기 스냅샷으로 열어 같은 revision과 보관 기한 안의 결과만 노출한다. */
export const createSlackReviewReader = (dataDirectory: string, receiver: SlackReceiverConfig, clock = () => new Date()) => {
  const config = getSlackListIds(receiver).length ? { ...receiver, listAnalysisEnabled: true as const } : receiver;
  const read = (selection?: Selection): SlackReviewDetail[] => {
    const directory = lstatSync(dataDirectory);
    if (!directory.isDirectory() || realpathSync(dataDirectory) !== dataDirectory || directory.uid !== process.getuid?.()
      || (directory.mode & 0o7777) !== 0o700) return invalid();
    const source = openSnapshot(join(dataDirectory, 'tasks.sqlite'));
    if (!source) return [];
    let analysis: DatabaseSync | null = null;
    try {
      if (!hasSlackSourceMigration(source)) return invalid();
      const now = clock();
      const items = receipts(source, config, now, selection);
      if (!items.length || (selection && items.length !== 1)) return [];
      const path = join(dataDirectory, 'slack-analysis.sqlite');
      analysis = openSnapshot(path);
      const at = clock();
      const ledger = analysis ? prepareSlackAnalysisReview(analysis, path, at) : null;
      return items.filter(item => item.expiresAt > at.toISOString())
        .map(item => reviewReceipt(item, ledger, config, at.toISOString(), !!selection));
    } finally { analysis?.close(); source.close(); }
  };
  return {
    list: (): SlackReviewMention[] => read().map(detail => detail.mention),
    detail: (sourceId: string, messageTs: string, itemId?: string): SlackReviewDetail | null =>
      read({ sourceId, messageTs, ...(itemId === undefined ? {} : { itemId }) })[0] ?? null,
  };
};
