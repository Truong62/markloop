const CHANNEL_NAMESPACE = '/markloop';

export const projectChannel = (projectId: string): string => `${CHANNEL_NAMESPACE}/project/${projectId}`;

export const peersChannel = (projectId: string): string => `${CHANNEL_NAMESPACE}/peers/${projectId}`;

export const userChannel = (userId: string): string => `${CHANNEL_NAMESPACE}/user/${userId}`;

export type RealtimeEventType =
  | 'pin:created'
  | 'pin:status'
  | 'pin:deleted'
  | 'comment:created'
  | 'prototype:updated'
  | 'agent:seen'
  | 'notification:created';

export interface RealtimeEnvelope {
  type: RealtimeEventType;
  payload: unknown;
  truncated?: true;
}
