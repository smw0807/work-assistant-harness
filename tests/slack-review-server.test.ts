import assert from 'node:assert/strict';
import { request } from 'node:http';
import { test } from 'node:test';
import { startSlackReviewServer } from '../src/cli/slack-review-server.js';
import type { SlackReviewDetail, SlackReviewMention } from '../src/domain/slack-review.js';

const mention: SlackReviewMention = {
  sourceId: 'C_TEST', messageTs: '1700000000.000001', kind: 'channel', status: 'RECORDED',
  receivedAt: '2023-11-14T22:13:20.000Z',
};
const detail: SlackReviewDetail = { mention, report: null, reason: null, expiresAt: null };
const reader = {
  list: () => [mention],
  detail: (sourceId: string, messageTs: string) => sourceId === mention.sourceId && messageTs === mention.messageTs ? detail : null,
};

test('local review serves the page and returns only the requested list or detail', async () => {
  const server = await startSlackReviewServer(reader);
  try {
    const { origin, hash, hostname } = new URL(server.url);
    assert.equal(hostname, '127.0.0.1');
    assert.match(hash, /^#[A-Za-z0-9_-]{43}$/);
    const requestOptions = { headers: { Authorization: `Bearer ${hash.slice(1)}`, Origin: origin } };
    for (const [path, contentType] of [['/', 'text/html'], ['/review.css', 'text/css'], ['/review.js', 'text/javascript']] as const) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type'), `${contentType}; charset=utf-8`);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.match(response.headers.get('Content-Security-Policy')!, /frame-ancestors 'none'/);
      const body = await response.text();
      assert.ok(body.length > 0 && !body.includes(hash.slice(1)));
    }
    const list = await fetch(origin + '/api/mentions', requestOptions);
    assert.deepEqual(await list.json(), { mentions: [mention] });
    assert.equal(list.headers.get('Cache-Control'), 'no-store');
    const item = await fetch(`${origin}/api/mentions/${mention.sourceId}/${mention.messageTs}`, requestOptions);
    assert.deepEqual(await item.json(), detail);
    const missing = await fetch(`${origin}/api/mentions/C_TEST/1700000000.000002`, requestOptions);
    assert.equal(missing.status, 404);
    assert.equal((await fetch(origin + '/package.json')).status, 404);
  } finally { await server.close(); }
  await assert.rejects(fetch(new URL('/api/mentions', server.url)));
});

test('unauthorized, cross-origin and non-GET requests cannot read any records', async () => {
  let reads = 0;
  const server = await startSlackReviewServer({
    list: () => { reads++; return []; },
    detail: () => { reads++; return null; },
  });
  try {
    const { origin, hash } = new URL(server.url);
    const url = origin + '/api/mentions';
    const headers = { Authorization: `Bearer ${hash.slice(1)}` };
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { Authorization: 'Bearer unrecognized' } })).status, 401);
    assert.equal((await fetch(url, { headers: { ...headers, Origin: 'null' } })).status, 403);
    assert.equal((await fetch(url, { headers: { ...headers, 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    const wrongHostStatus = await new Promise<number | undefined>((resolve, reject) => {
      const req = request(url, { headers: { ...headers, Host: 'elsewhere.invalid' } }, response => {
        response.resume();
        resolve(response.statusCode);
      });
      req.once('error', reject);
      req.end();
    });
    assert.equal(wrongHostStatus, 403);
    for (const method of ['POST', 'HEAD', 'OPTIONS']) {
      const response = await fetch(url, { headers, method });
      assert.equal(response.status, 405);
      assert.equal(response.headers.get('Allow'), 'GET');
    }
    assert.equal(reads, 0);
  } finally { await server.close(); }
});

test('the review API accepts list item and comment IDs and keeps reader failures private', async () => {
  const seen: [string, string, string | undefined][] = [];
  const server = await startSlackReviewServer({
    list: () => { throw new Error('synthetic private detail'); },
    detail: (sourceId, commentId, itemId) => { seen.push([sourceId, commentId, itemId]); return null; },
  });
  try {
    const { origin, hash } = new URL(server.url);
    const options = { headers: { Authorization: `Bearer ${hash.slice(1)}` } };
    const response = await fetch(origin + '/api/mentions', options);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'REVIEW_UNAVAILABLE' });
    await fetch(origin + '/api/mentions/F_LIST/COMMENT_2', options);
    await fetch(origin + '/api/mentions/F_LIST/COMMENT_2/RecordA', options);
    await fetch(origin + '/api/mentions/F_LIST/COMMENT_2/RecordB', options);
    await fetch(origin + '/api/mentions/F_LIST/COMMENT_2/RecordC/extra', options);
    assert.deepEqual(seen, [
      ['F_LIST', 'COMMENT_2', undefined],
      ['F_LIST', 'COMMENT_2', 'RecordA'],
      ['F_LIST', 'COMMENT_2', 'RecordB'],
    ]);
  } finally { await server.close(); }
});
