export { AiStatus, PinStatus } from 'generated/prisma/client';

export const AGENT_AUTHOR_NAME = 'Markloop Agent';
export const ANONYMOUS_AUTHOR_NAME = 'Ẩn danh';

export const PinCommentKind = {
  COMMENT: 'comment',
  UPDATE: 'update',
  QUESTION: 'question',
} as const;
export type PinCommentKind = (typeof PinCommentKind)[keyof typeof PinCommentKind];
