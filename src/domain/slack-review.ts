import type { ReadonlyReport } from './readonly-investigation.js';
import type { SlackCollectedRequest } from './slack.js';

export interface SlackReviewMention {
  sourceId: string;
  messageTs: string;
  kind: 'channel' | 'list';
  itemId?: string;
  receivedAt: string;
  status: SlackCollectedRequest['status'] | 'RUNNING' | 'REPORTED' | 'FAILED' | 'INTERRUPTED' | 'EXPIRED';
}

export interface SlackReviewDetail {
  mention: SlackReviewMention;
  report: ReadonlyReport | null;
  reason: string | null;
  expiresAt: string | null;
}
