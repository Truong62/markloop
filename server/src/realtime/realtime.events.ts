import type { Prisma } from 'generated/prisma/client';
import type { NotificationWithRefs } from 'src/notification/notification.repo';
import type { PinWithComments } from 'src/pin/pin.repo';
import type { userBasicSelect } from 'src/shared/repository/select';

export type PinCommentWithAuthor = Prisma.PinCommentGetPayload<{
  include: { author: { select: typeof userBasicSelect } };
}>;

export interface PresenceUser {
  clientId: string;
  userId: string | null;
  name: string;
  avatar: string | null;
}

export interface CursorPayload {
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export interface ClientToServerEvents {
  'project:join': (
    p: { projectId: string; versionId?: string },
    ack: (state: { users: PresenceUser[] }) => void,
  ) => void;
  'project:leave': (p: { projectId: string }) => void;
  'cursor:move': (p: { projectId: string } & CursorPayload) => void;
  'comment:typing': (p: { projectId: string; pinId: string; typing: boolean }) => void;
}

export interface ServerToClientEvents {
  'pin:created': (pin: PinWithComments) => void;
  'pin:status': (pin: PinWithComments) => void;
  'pin:deleted': (p: { pinId: string }) => void;
  'comment:created': (comment: PinCommentWithAuthor) => void;
  'presence:state': (p: { users: PresenceUser[] }) => void;
  'presence:join': (user: PresenceUser) => void;
  'presence:leave': (p: { clientId: string }) => void;
  'cursor:update': (p: { clientId: string } & CursorPayload) => void;
  'comment:typing': (p: { clientId: string; pinId: string; typing: boolean }) => void;
  'agent:seen': (p: { at: string }) => void;
  // A new version went live (AI auto-approve patch or a human-approved version) → clients reload the prototype iframe.
  'prototype:updated': (p: { at: string }) => void;
  'notification:created': (notification: NotificationWithRefs) => void;
  'admin:presence': (payload: { online: number }) => void;
}

export interface SocketData {
  userId: string | null;
  name: string;
  avatar: string | null;
}

export const projectRoom = (projectId: string): `project:${string}` => `project:${projectId}`;

export const userRoom = (userId: string): `user:${string}` => `user:${userId}`;

export const ADMIN_ROOM = 'admin';
