import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { SlackReviewDetail, SlackReviewMention } from '../domain/slack-review.js';

interface SlackReviewReader {
  list(): SlackReviewMention[];
  detail(sourceId: string, messageTs: string, itemId?: string): SlackReviewDetail | null;
}

const assetFiles = [
  ['/', 'index.html', 'text/html'],
  ['/review.css', 'review.css', 'text/css'],
  ['/review.js', 'review.js', 'text/javascript'],
] as const;

const readAssets = async () => {
  // tsc는 정적 파일을 dist로 복사하지 않으므로 실행 모듈 기준으로 저장소의 화면 파일을 찾는다.
  const directory = new URL(import.meta.url.endsWith('.ts') ? '../web/slack-review/' : '../../../src/web/slack-review/', import.meta.url);
  const assets = await Promise.all(assetFiles.map(async ([route, file, type]) => {
    const body = await readFile(new URL(file, directory));
    return [route, { type, body }] as const;
  }));
  return new Map<string, { type: string; body: Buffer }>(assets);
};

const isLocalRequest = (request: IncomingMessage): boolean => {
  const expectedHost = `127.0.0.1:${request.socket.localPort}`;
  const { host, origin, 'sec-fetch-site': site } = request.headersDistinct;
  return host?.length === 1 && host[0] === expectedHost
    && (origin === undefined || origin.length === 1 && origin[0] === `http://${expectedHost}`)
    && (site === undefined || site.length === 1 && (site[0] === 'same-origin' || site[0] === 'none'));
};

const isAuthorized = (request: IncomingMessage, expected: Buffer): boolean => {
  const authorization = request.headersDistinct.authorization;
  if (authorization?.length !== 1) return false;
  const received = Buffer.from(authorization[0]!);
  return received.length === expected.length && timingSafeEqual(received, expected);
};

const sendJson = (response: ServerResponse, status: number, value: unknown): void => {
  const body = JSON.stringify(value);
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(body);
};

const securityHeaders = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
} as const;

export const startSlackReviewServer = async (reader: SlackReviewReader): Promise<{ url: string; close(): Promise<void> }> => {
  const assets = await readAssets();
  const token = randomBytes(32).toString('base64url');
  const expectedAuthorization = Buffer.from(`Bearer ${token}`);
  const server = createServer({ maxHeaderSize: 8192 }, (request, response) => {
    for (const [name, value] of Object.entries(securityHeaders)) response.setHeader(name, value);
    if (!isLocalRequest(request)) return sendJson(response, 403, { error: 'FORBIDDEN' });
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      return sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    }
    const path = request.url ?? '';
    const asset = assets.get(path);
    if (asset) {
      response.writeHead(200, { 'Content-Type': `${asset.type}; charset=utf-8` });
      response.end(asset.body);
      return;
    }
    if (!path.startsWith('/api/')) return sendJson(response, 404, { error: 'NOT_FOUND' });
    if (!isAuthorized(request, expectedAuthorization)) return sendJson(response, 401, { error: 'UNAUTHORIZED' });
    try {
      if (path === '/api/mentions') return sendJson(response, 200, { mentions: reader.list() });
      const match = /^\/api\/mentions\/([A-Za-z0-9_-]{1,128})\/(\d{1,20}\.\d{1,10}|[A-Za-z0-9_-]{1,128})(?:\/([A-Za-z0-9_-]{1,128}))?$/u.exec(path);
      if (match) {
        const detail = reader.detail(match[1]!, match[2]!, match[3]);
        if (detail) return sendJson(response, 200, detail);
      }
      return sendJson(response, 404, { error: 'NOT_FOUND' });
    } catch {
      return sendJson(response, 503, { error: 'REVIEW_UNAVAILABLE' });
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('SLACK_REVIEW_ADDRESS_UNAVAILABLE');
  }
  return {
    url: `http://127.0.0.1:${address.port}/#${token}`,
    close: () => new Promise<void>(resolve => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
};
