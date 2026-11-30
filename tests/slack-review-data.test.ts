import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { createSlackReviewReader } from '../src/adapters/slack-review-data.js';
import { SqliteSlackInbox } from '../src/adapters/sqlite-slack-inbox.js';
import { SqliteSlackAnalysisStore } from '../src/adapters/sqlite-slack-analysis.js';
import type { ReadonlyReport } from '../src/domain/readonly-investigation.js';
import type { SlackMessageChange, SlackReceiverConfig } from '../src/domain/slack.js';

const config: SlackReceiverConfig = { workspaceId: 'TDEMO', channelIds: ['CDEMO'], targetUserId: 'UOWNER', listId: 'FDEMO',
  listAnalysisEnabled: true, liveReadEnabled: false, retentionHours: 48, maxPending: 10,
  thread: { maxMessages: 30, maxBytes: 16_384, maxPages: 3 } };
const start = Date.parse('2026-11-30T00:00:00.000Z');
const now = new Date(start);
const ts = '1796000000.000001';
const event: SlackMessageChange = { kind: 'created', workspaceId: 'TDEMO', channelId: 'CDEMO',
  eventId: 'EDEMO', messageTs: ts, revision: ts, threadTs: ts, requesterId: 'UAUTHOR', mentionsTarget: true,
  text: '<@UOWNER> 합성 원문' };
const report: ReadonlyReport = { classification: 'question', summary: '합성 요청',
  facts: [{ text: '확인 요청을 받았습니다.', references: [{ evidenceId: `slack-message-${ts}`, startLine: 1, endLine: 1 }] }],
  hypotheses: [], answerDraft: '검토용 합성 답변', questions: [], limitations: ['합성 문맥만 확인했습니다.'], suggestions: [] };

const setup = (context: TestContext) => {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'slack-review-data-')));
  chmodSync(directory, 0o700);
  context.after(() => rmSync(directory, { force: true, recursive: true }));
  let at = start;
  const source = join(directory, 'tasks.sqlite');
  const analysis = join(directory, 'slack-analysis.sqlite');
  const reader = createSlackReviewReader(directory, config, () => new Date(at));
  return { directory, source, analysis, reader, setClock: (value: number) => { at = value; } };
};

const recordChannel = (inbox: SqliteSlackInbox, message = event): void => {
  assert.equal(inbox.receive(message, now), 'accepted');
  assert.ok(inbox.claim(message.eventId, message.workspaceId));
  inbox.complete(message, { complete: true, reason: null,
    messages: [{ ts: message.messageTs, user: message.requesterId, text: message.text }] }, now);
};

test('읽기 전용 화면은 DB를 생성하지 않고 수신·분석 시각과 원본 범위를 검증한다', context => {
  const h = setup(context);
  assert.deepEqual(h.reader.list(), []);
  assert.deepEqual(readdirSync(h.directory), []);
  const inbox = new SqliteSlackInbox(h.source, config);
  try {
    assert.equal(inbox.receive(event, now), 'accepted');
    assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'RECEIVED');
    assert.deepEqual(createSlackReviewReader(h.directory, { ...config, targetUserId: 'UOTHER' }, () => now).list(), []);
    assert.equal(h.reader.detail('COTHER', ts), null);
    assert.equal(h.reader.detail('CDEMO', ts, 'ITEM'), null);
    inbox.claim(event.eventId, event.workspaceId);
    inbox.complete(event, { complete: true, reason: null, messages: [{ ts, user: event.requesterId, text: event.text }] }, now);
    assert.equal(h.reader.list()[0]?.status, 'RECORDED');
    assert.deepEqual(readdirSync(h.directory), ['tasks.sqlite']);
    const ledger = new SqliteSlackAnalysisStore(h.analysis);
    try {
      const sourceHash = inbox.find(event.workspaceId, event.channelId, ts)?.sourceHash;
      assert.ok(sourceHash);
      const expires = new Date(start + 86_400_000).toISOString();
      const run = ledger.begin({ workspaceId: 'TDEMO', channelId: 'CDEMO', messageTs: ts, revision: ts,
        sourceHash, scopeHash: 'b'.repeat(64), policyHash: 'a'.repeat(64), expiresAt: expires }, now).record!;
      assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'RUNNING');
      ledger.finish(run.runId, { status: 'REPORTED', responseHash: 'c'.repeat(64), report }, now);
      const before = [readFileSync(h.source), readFileSync(h.analysis)];
      assert.deepEqual(h.reader.list(), [{ kind: 'channel', messageTs: ts, sourceId: 'CDEMO', status: 'REPORTED', receivedAt: now.toISOString() }]);
      const detail = h.reader.detail('CDEMO', ts);
      assert.deepEqual(detail?.report, report);
      assert.doesNotMatch(JSON.stringify(detail), /합성 원문|sourceHash|UAUTHOR|receiverHash|scopeHash/u);
      h.setClock(start + 86_400_000);
      assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'EXPIRED');
      assert.equal(h.reader.detail('CDEMO', ts)?.report, null);
      h.setClock(start + 2 * 86_400_000);
      assert.deepEqual(h.reader.list(), []);
      assert.deepEqual([readFileSync(h.source), readFileSync(h.analysis)], before);
    } finally { ledger.close(); }
  } finally { inbox.close(); }
});

test('편집·삭제로 변경된 원본과 맞지 않는 이전 초안은 노출하지 않는다', context => {
  const h = setup(context);
  const inbox = new SqliteSlackInbox(h.source, config);
  const ledger = new SqliteSlackAnalysisStore(h.analysis);
  try {
    recordChannel(inbox);
    const sourceHash = inbox.find(event.workspaceId, event.channelId, ts)!.sourceHash!;
    const run = ledger.begin({ workspaceId: event.workspaceId, channelId: event.channelId, messageTs: ts, revision: ts,
      sourceHash, scopeHash: 'b'.repeat(64), policyHash: 'a'.repeat(64), expiresAt: new Date(start + 10_000).toISOString() }, now).record!;
    ledger.finish(run.runId, { status: 'REPORTED', responseHash: 'c'.repeat(64), report }, now);
    const changedScope = createSlackReviewReader(h.directory, { ...config, channelIds: ['CDEMO', 'COTHER'] }, () => now);
    assert.equal(changedScope.detail('CDEMO', ts)?.mention.status, 'INVALIDATED');
    assert.equal(changedScope.detail('CDEMO', ts)?.report, null);
    recordChannel(inbox, { ...event, kind: 'edited', eventId: 'EEDIT', text: '<@UOWNER> 바뀐 원문', revision: '1796000001.000001' });
    assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'RECORDED');
    assert.equal(h.reader.detail('CDEMO', ts)?.report, null);
    inbox.receive({ ...event, eventId: 'EDELETED', kind: 'deleted', revision: '1796000002.000001', mentionsTarget: false, text: '' }, now);
    assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'INVALIDATED');
    assert.equal(h.reader.detail('CDEMO', ts)?.reason, 'REQUEST_DELETED');
  } finally { ledger.close(); inbox.close(); }
});

test('리스트에서 댓글 식별자만 감지한 항목과 전체 분석 항목을 수신 순서대로 표시한다', context => {
  const h = setup(context);
  const inbox = new SqliteSlackInbox(h.source, config);
  const ledger = new SqliteSlackAnalysisStore(h.analysis);
  try {
    const root = '1795999999.000001';
    const binding = [{ itemId: 'ITEM', threadTs: root }];
    inbox.applyListSnapshot('FDEMO', [], start, binding);
    const ordinary = { itemId: 'ITEM', commentId: 'LEGACYID', mentionsTarget: true, text: '목록 댓글' };
    inbox.applyListSnapshot('FDEMO', [ordinary], start + 1, binding);
    inbox.applyListSnapshot('FDEMO', [ordinary, { ...ordinary, commentId: ts }], start + 2, binding, true);
    inbox.refreshListAnalysisThread('FDEMO', 'ITEM', root, { mentionTs: [ts], thread: { complete: true, reason: null,
      messages: [{ ts: root, user: 'UROOT', text: '합성 요청' }, { ts, user: 'UAUTHOR', text: event.text }] } }, start + 3);
    const sourceHash = inbox.findListAnalysisRequest('FDEMO', ts, start + 3)!.sourceHash!;
    const run = ledger.begin({ workspaceId: config.workspaceId, channelId: 'FDEMO', messageTs: ts, revision: ts,
      sourceHash, scopeHash: 'b'.repeat(64), policyHash: 'a'.repeat(64), expiresAt: new Date(start + 3600_000).toISOString() }, new Date(start + 4)).record!;
    ledger.finish(run.runId, { status: 'REPORTED', responseHash: 'c'.repeat(64), report }, new Date(start + 5));
    h.setClock(start + 5);
    assert.deepEqual(h.reader.list().map(item => [item.kind, item.messageTs, item.status]),
      [['list', ts, 'REPORTED'], ['list', 'LEGACYID', 'RECORDED']]);
    assert.deepEqual(h.reader.detail('FDEMO', ts)?.report, report);
    assert.deepEqual(h.reader.detail('FDEMO', ts, 'ITEM')?.report, report);
    assert.equal(h.reader.detail('FDEMO', 'LEGACYID')?.report, null);
    assert.deepEqual(createSlackReviewReader(h.directory, { ...config, targetUserId: 'UOTHER' }, () => new Date(start + 5)).list(), []);
    inbox.invalidateListAnalysis('FDEMO', 'SLACK_LIST_THREAD_CHANGED', start + 5, 'ITEM');
    assert.equal(h.reader.detail('FDEMO', ts)?.mention.status, 'INVALIDATED');
    assert.equal(h.reader.detail('FDEMO', ts)?.report, null);
  } finally { ledger.close(); inbox.close(); }
});

test('같은 댓글 ID를 가진 리스트 항목은 각각의 항목 ID로 조회한다', context => {
  const h = setup(context);
  const inbox = new SqliteSlackInbox(h.source, config);
  try {
    inbox.applyListSnapshot('FDEMO', [], start);
    const first = { itemId: 'IFIRST', commentId: 'DUPLICATE', text: '첫 항목', mentionsTarget: true };
    const second = { ...first, itemId: 'ISECOND', text: '둘째 항목' };
    inbox.applyListSnapshot('FDEMO', [first], start + 1);
    inbox.applyListSnapshot('FDEMO', [first, second], start + 2);
    h.setClock(start + 2);
    const mentions = h.reader.list();
    assert.deepEqual(mentions.map(mention => [mention.messageTs, mention.itemId]), [['DUPLICATE', 'ISECOND'], ['DUPLICATE', 'IFIRST']]);
    assert.equal(h.reader.detail('FDEMO', 'DUPLICATE'), null);
    assert.equal(h.reader.detail('FDEMO', 'DUPLICATE', 'IMISSING'), null);
    for (const mention of mentions) {
      assert.deepEqual(h.reader.detail(mention.sourceId, mention.messageTs, mention.itemId)?.mention, mention);
    }
  } finally { inbox.close(); }
});

test('이관 전 저장소·심볼릭 링크·경로 권한 오류는 DB를 변경하지 않고 거부한다', context => {
  const h = setup(context);
  const legacy = new DatabaseSync(h.source);
  legacy.exec('CREATE TABLE legacy_marker(id INTEGER)');
  legacy.close(); chmodSync(h.source, 0o600);
  const before = readFileSync(h.source);
  assert.throws(() => h.reader.list());
  assert.deepEqual(readFileSync(h.source), before);
  rmSync(h.source);
  const other = join(h.directory, 'elsewhere');
  const dummy = new DatabaseSync(other);
  dummy.close(); chmodSync(other, 0o600);
  symlinkSync(other, h.source);
  assert.throws(() => h.reader.list());
  rmSync(h.source);
  chmodSync(h.directory, 0o755);
  assert.throws(() => h.reader.list());
});

test('기존 채널 행은 수신 해시로 대상이 확인될 때만 보여 주고 이후 수신 시 대상 ID를 기록한다', context => {
  const h = setup(context);
  const currentInbox = new SqliteSlackInbox(h.source, config);
  try { recordChannel(currentInbox); } finally { currentInbox.close(); }
  const old = new DatabaseSync(h.source);
  old.exec('ALTER TABLE slack_requests DROP COLUMN target_id');
  old.close();
  assert.equal(h.reader.detail('CDEMO', ts)?.mention.status, 'RECORDED');
  const other = createSlackReviewReader(h.directory, { ...config, targetUserId: 'UOTHER' }, () => now);
  assert.deepEqual(other.list(), []);
  const reopened = new SqliteSlackInbox(h.source, config);
  const second = '1796000000.000002';
  try {
    reopened.receive({ ...event, revision: second, threadTs: second, messageTs: second, eventId: 'ESECOND' }, now);
    assert.equal(h.reader.detail('CDEMO', second)?.mention.status, 'RECEIVED');
    assert.deepEqual(other.list(), []);
    reopened.prune(new Date(start + 2 * 86_400_000));
  } finally { reopened.close(); }
  const checked = new DatabaseSync(h.source, { readOnly: true });
  try { assert.deepEqual(checked.prepare('SELECT target_id FROM slack_requests').all().map(row => row.target_id), [null, null]); }
  finally { checked.close(); }
});

test('읽기 전용 검토는 WAL 파일을 열어 공유 메모리를 만들지 않는다', context => {
  const h = setup(context);
  const db = new DatabaseSync(h.source);
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE migration_probe(id INTEGER)');
  db.close(); chmodSync(h.source, 0o600);
  assert.deepEqual(readdirSync(h.directory), ['tasks.sqlite']);
  const before = readFileSync(h.source);
  assert.throws(() => h.reader.list());
  assert.deepEqual(readdirSync(h.directory), ['tasks.sqlite']);
  assert.deepEqual(readFileSync(h.source), before);
});
