export { AiStatus, PinStatus } from 'generated/prisma/client';

export const AGENT_AUTHOR_NAME = 'Markloop Agent';
export const ANONYMOUS_AUTHOR_NAME = 'Ẩn danh';

export const PinCommentKind = {
  COMMENT: 'comment',
  UPDATE: 'update',
  QUESTION: 'question',
} as const;
export type PinCommentKind = (typeof PinCommentKind)[keyof typeof PinCommentKind];

export const AI_QUEUED_STALE_MS = 15 * 60 * 1000;
export const AI_WORKING_STALE_MS = 30 * 60 * 1000;
const AI_SWEEP_GRACE_MS = 60 * 1000;
export const AI_QUEUED_SWEEP_DELAY_MS = AI_QUEUED_STALE_MS + AI_SWEEP_GRACE_MS;
export const AI_WORKING_SWEEP_DELAY_MS = AI_WORKING_STALE_MS + AI_SWEEP_GRACE_MS;
