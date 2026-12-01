import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SlackReadClient } from '../src/adapters/slack-read-client.js';
import { HarnessError } from '../src/domain/errors.js';

const listId = 'FSYNTH', itemId = 'RecSYNTH', target = 'UOWNER';
const root = { type: 'message', subtype: 'list_record', user: 'USYSTEM', ts: '11.000001', text: '이 항목의 논의',
  thread_ts: '11.000001', list_record_id: itemId, channel: 'CSYNTH', reply_count: 1 };
const reply = { type: 'message', user: 'UAUTHOR', ts: '11.000002', thread_ts: root.ts, text: '<@UOWNER|담당자> 확인 부탁합니다.' };
const limits = { maxMessages: 20, maxPages: 5, maxBytes: 16_384 };
const signal = new AbortController().signal;
const readPages = (pages: unknown[], bounds = limits) => {
  const urls: URL[] = [];
  const client = new SlackReadClient({ webToken: 'offline', allowedListIds: [listId] }, {
    fetch: async (input, init) => {
      assert.equal(init?.redirect, 'error');
      urls.push(new URL(String(input)));
      return Response.json(pages[urls.length - 1]);
    },
  });
  return { urls, result: client.readListAnalysisThread(listId, itemId, root.ts, target, bounds, signal) };
};

test('채널과 리스트는 반복 루트를 한 번 세어 200건을 전부 읽고 누락이나 201번째 메시지를 차단한다', async () => {
  for (const list of [false, true]) {
    for (const total of [199, 200, 201]) {
      const parent = { ...root, channel: 'CSYNTH', reply_count: 199 };
      // 한 페이지가 15건일 때 서버가 다음 페이지의 첫 위치에 부모를 다시 포함할 수 있다.
      const rows = Array.from({ length: total - 1 }, (_, i) => ({
        ...reply, ts: `11.${String(i + 2).padStart(6, '0')}`, text: i === 198 ? '<@UOWNER> 확인' : '대화',
      }));
      let page = 0;
      const client = new SlackReadClient({ webToken: 'offline', allowedListIds: [listId] }, { fetch: async (input) => {
        const params = new URL(String(input)).searchParams;
        assert.equal(params.get('cursor'), page ? String(page) : null);
        assert.equal(params.get('limit'), list ? '15' : '100');
        const batch = rows.slice(page * 14, (page + 1) * 14);
        const hasMore = ++page * 14 < rows.length;
        return Response.json({ ok: true, messages: [parent, ...batch], has_more: hasMore,
          response_metadata: { next_cursor: hasMore ? String(page) : '' } });
      } });
      const result = list
        ? (await client.readListAnalysisThread(listId, itemId, root.ts, target, { maxMessages: 200, maxPages: 20, maxBytes: 65_536 }, signal)).thread
        : await client.readThread('CSYNTH', root.ts);
      assert.equal(result.complete, total === 200);
      if (total === 200) {
        assert.equal(result.messages.length, total);
        assert.equal(result.messages.at(-1)!.ts, '11.000200');
      } else assert.equal(result.reason, total === 199 ? 'SLACK_INVALID_RESPONSE' : 'SLACK_THREAD_MESSAGE_LIMIT');
    }
  }
});

const listThreadPages = (batches: number[][], replyCount = 6, latestReply = '11.000007') => {
  const parent = { ...root, reply_count: replyCount, latest_reply: latestReply };
  return batches.map((batch, index) => ({
    ok: true, messages: [parent, ...batch.map(number => ({
      ...reply, ts: `11.${String(number).padStart(6, '0')}`, text: number === 3 || number === 6 ? '<@UOWNER> 확인' : '대화',
    }))],
    has_more: index < batches.length - 1, response_metadata: { next_cursor: index < batches.length - 1 ? String(index + 1) : '' },
  }));
};

test('리스트 답글 페이지가 오래된 묶음이나 최신 묶음부터 도착해도 메시지와 멘션을 시간순으로 반환한다', async () => {
  const oldestFirst = [[2, 3], [4, 5], [6, 7]];
  for (const batches of [oldestFirst, [...oldestFirst].reverse()]) {
    const { thread, mentionTs } = await readPages(listThreadPages(batches)).result;
    assert.equal(thread.complete, true);
    assert.deepEqual(thread.messages.map(message => message.ts), [
      root.ts, '11.000002', '11.000003', '11.000004', '11.000005', '11.000006', '11.000007',
    ]);
    assert.deepEqual(mentionTs, ['11.000003', '11.000006']);
  }
});

test('리스트 페이지 내부 역순, 페이지 범위 겹침·중복·방향 전환과 루트 집계 불일치는 차단한다', async () => {
  const newestFirst = [[6, 7], [4, 5], [2, 3]];
  for (const pages of [
    listThreadPages([[6, 7], [5, 4], [2, 3]]),
    listThreadPages([[5, 6, 7], [3, 4, 5], [2]]),
    listThreadPages([[4, 7], [5, 6], [2, 3]]),
    listThreadPages([[4, 5], [2, 3], [6, 7]]),
    listThreadPages(newestFirst, 7),
    listThreadPages(newestFirst, 6, '11.000003'),
  ]) {
    assert.deepEqual(await readPages(pages).result, {
      thread: { messages: [], complete: false, reason: 'SLACK_INVALID_RESPONSE' }, mentionTs: [],
    });
  }
});

test('등록한 파일 대화의 루트와 모든 답글을 순서대로 보존하고 직접 멘션만 식별한다', async () => {
  const parent = { ...root, reply_count: 5, latest_reply: '11.000006',
    list_record: { record: { record_id: itemId, fields: [{ text: '비공개 열 내용' }] } } };
  const context = '이전 대화 '.repeat(230) + ' a@example.test';
  const first = { ...reply, text: context };
  const quoted = { ...reply, ts: '11.000003', text: '', blocks: [{ type: 'rich_text', elements: [
    { type: 'rich_text_quote', elements: [{ type: 'user', user_id: target }, { type: 'text', text: ' 인용' }] },
  ] }] };
  const mention = { ...reply, ts: '11.000004', attachments: [{ text: '다른 첨부' }] };
  const own = { ...reply, ts: '11.000005', user: target, text: '내가 남긴 보충 <@UOWNER>' };
  const rich = { ...reply, ts: '11.000006', text: '담당자 확인', blocks: [{ type: 'rich_text', elements: [
    { type: 'rich_text_section', elements: [{ type: 'user', user_id: target }, { type: 'text', text: ' 영상을 올리면 ' },
      { type: 'text', text: 'TIMEOUT', style: { code: true } }, { type: 'text', text: '이 발생합니다.' }] },
    { type: 'rich_text_quote', elements: [{ type: 'text', text: '원래는 업로드 즉시 재생' }] },
    { type: 'rich_text_preformatted', elements: [{ type: 'text', text: 'status = 408' }] },
  ] }] };
  const { urls, result } = readPages([
    { ok: true, messages: [parent, first, quoted], has_more: true, response_metadata: { next_cursor: 'next+/=' } },
    { ok: true, messages: [parent, mention, own, rich], has_more: false },
  ]);
  const snapshot = await result;
  assert.equal(snapshot.thread.complete, true);
  assert.deepEqual(snapshot.mentionTs, [mention.ts, rich.ts]);
  assert.deepEqual(snapshot.thread.messages.map(m => m.text), [root.text, context.replace('a@example.test', '[REDACTED_EMAIL]'),
    '> <@UOWNER> 인용', '<@UOWNER> 확인 부탁합니다.', own.text,
    ['<@UOWNER> 영상을 올리면 `TIMEOUT`이 발생합니다.', '> 원래는 업로드 즉시 재생', '```', 'status = 408', '```'].join('\n')]);
  assert.deepEqual(snapshot.thread.messages.map(m => m.user), [root.user, first.user, quoted.user, mention.user, own.user, rich.user]);
  assert.equal(JSON.stringify(snapshot).includes('비공개 열 내용'), false);
  assert.equal(JSON.stringify(snapshot).includes('다른 첨부'), false);
  assert.equal(urls.length, 2);
  for (const url of urls) {
    assert.equal(url.origin + url.pathname, 'https://slack.com/api/conversations.replies');
    assert.equal(url.searchParams.get('channel'), 'CSYNTH');
    assert.equal(url.searchParams.get('ts'), root.ts);
    assert.equal(url.searchParams.has('oldest'), false);
  }
  assert.equal(urls[1]!.searchParams.get('cursor'), 'next+/=');
});

test('메시지 참조와 표시 문구를 순서대로 보존하고 직접 사용자 멘션만 식별한다', async () => {
  const reference = { type: 'message_mention', channel_id: 'COTHER', message_ts: '10.000001', author_id: target };
  const labeledReference = { ...reference, message_ts: '10.000002', text: '<@UOWNER> 이전 논의',
    url: 'https://example.invalid/linked-message' };
  const context = { ...reply, text: '<@UOWNER> 알림용 문구', blocks: [{ type: 'rich_text', elements: [
    { type: 'rich_text_section', elements: [{ type: 'text', text: '참고 ' }, labeledReference] },
  ] }] };
  const mention = { ...reply, ts: '11.000003', text: '확인 요청', blocks: [{ type: 'rich_text', elements: [
    { type: 'rich_text_section', elements: [{ type: 'user', user_id: target }, { type: 'text', text: ' ' }, reference,
      { type: 'text', text: ' 확인해 주세요.' }] },
  ] }] };
  const { urls, result } = readPages([{ ok: true, messages: [{ ...root, reply_count: 2 }, context, mention] }]);
  const snapshot = await result;
  assert.equal(snapshot.thread.complete, true);
  assert.deepEqual(snapshot.thread.messages.map(message => message.text), [
    root.text, '참고 [Slack 메시지 COTHER/10.000002] <@UOWNER> 이전 논의', '<@UOWNER> [Slack 메시지 COTHER/10.000001] 확인해 주세요.',
  ]);
  assert.deepEqual(snapshot.mentionTs, [mention.ts]);
  assert.equal(urls.length, 1);
  assert.equal(urls[0]!.origin + urls[0]!.pathname, 'https://slack.com/api/conversations.replies');
  assert.equal(urls[0]!.searchParams.get('ts'), root.ts);
  assert.equal(urls[0]!.searchParams.get('channel'), 'CSYNTH');
});

test('메시지 참조의 필수 속성이 없거나 잘못되면 알림용 본문이 있어도 부분 스레드를 반환하지 않는다', async () => {
  for (const fields of [
    { channel_id: 'COTHER' }, { message_ts: '10.000001' },
    { channel_id: 'C/OTHER', message_ts: '10.000001' }, { channel_id: 'COTHER', message_ts: 'not-a-timestamp' },
    { channel_id: 'COTHER', message_ts: '10.000001', text: 3 },
  ]) {
    const message = { ...reply, blocks: [{ type: 'rich_text', elements: [
      { type: 'rich_text_section', elements: [{ type: 'message_mention', ...fields }] },
    ] }] };
    const { result } = readPages([{ ok: true, messages: [root, message] }]);
    assert.deepEqual(await result, { thread: { complete: false, reason: 'SLACK_LIST_EXPORT_SCHEMA', messages: [] }, mentionTs: [] });
  }
});

test('다른 항목·루트, 누락, 중복, 삭제와 읽기 실패에서 부분 근거를 반환하지 않는다', async () => {
  const invalidPages = [
    { messages: [reply] },
    { messages: [{ ...root, list_record_id: 'RecOTHER' }, reply] },
    { messages: [{ ...root, list_record: { record: { id: 'RecOTHER' } } }, reply] },
    { messages: [root, { ...reply, list_id: 'FOTHER' }] },
    { messages: [root, { ...reply, channel: 'COTHER' }] },
    { messages: [root, { ...reply, thread_ts: '11.000003' }] },
    { messages: [root, { ...reply, ts: '10.000001' }] },
    { messages: [{ ...root, reply_count: 2 }, reply, reply] },
    { messages: [{ ...root, latest_reply: '11.000009' }, reply] },
    { messages: [root] },
    { messages: [{ ...root, reply_count: '1' }, reply] },
    { messages: [{ ...root, reply_count: undefined }, reply] },
    { messages: [root, { ...reply, user: undefined }] },
    { messages: [root, { ...reply, subtype: 'tombstone' }] },
    { messages: [root, { ...reply, blocks: [{ type: 'rich_text', elements: [{ type: 'rich_text_section',
      elements: [{ type: 'user', user_id: target }, { type: 'unknown_visible_node' }] }] }] }] },
    { messages: [root, reply], is_limited: true },
    { messages: [root, reply], has_more: true },
    { messages: [root, reply], response_metadata: { next_cursor: {} } },
    { ok: false, error: 'missing_scope' },
  ];
  for (const page of invalidPages) {
    const { thread, mentionTs } = await readPages([{ ok: true, ...page }]).result;
    assert.equal(thread.complete, false);
    assert.ok(thread.reason);
    assert.deepEqual(thread.messages, []);
    assert.deepEqual(mentionTs, []);
  }
});

test('조회 한도·커서 순환이 확인되면 분석할 수 없고 허용하지 않은 리스트는 요청하지 않는다', async () => {
  const page = { ok: true, messages: [root], response_metadata: { next_cursor: 'next' } };
  const end = { ok: true, messages: [root, reply] };
  const cases: [unknown[], typeof limits, string][] = [
    [[end], { ...limits, maxMessages: 1 }, 'SLACK_THREAD_MESSAGE_LIMIT'],
    [[end], { ...limits, maxBytes: 8 }, 'SLACK_THREAD_BYTE_LIMIT'],
    [[page], { ...limits, maxPages: 1 }, 'SLACK_THREAD_PAGE_LIMIT'],
    [[page, page], limits, 'SLACK_THREAD_REPEATED_CURSOR'],
    [[page, { ...end, messages: [{ ...root, text: '바뀐 본문' }, reply] }], limits, 'SLACK_INVALID_RESPONSE'],
  ];
  for (const [pages, bounds, reason] of cases) {
    assert.deepEqual(await readPages(pages, bounds).result, { thread: { messages: [], complete: false, reason }, mentionTs: [] });
  }
  const client = new SlackReadClient({ webToken: 'offline', allowedListIds: [listId] }, { fetch: () => assert.fail() });
  await assert.rejects(client.readListAnalysisThread('FOTHER', itemId, root.ts, target, limits, signal),
    (error: unknown) => error instanceof HarnessError && error.code === 'SLACK_LIST_DENIED');
  assert.equal((await client.readListAnalysisThread(listId, itemId, root.ts, target, limits, AbortSignal.abort())).thread.reason,
    'SLACK_REQUEST_CANCELLED');
});
