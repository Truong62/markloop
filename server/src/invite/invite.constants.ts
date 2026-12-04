import { WorkspaceRole } from 'src/shared/constants/workspace.constants';

export const InviteStatus = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REVOKED: 'revoked',
} as const;

export const EMAIL_INVITE_TTL_DAYS = 7;
export const LINK_INVITE_TTL_DAYS = 30;
export const INVITE_TOKEN_BYTES = 18;
export const DEFAULT_LINK_ROLE: WorkspaceRole = WorkspaceRole.COMMENTER;
