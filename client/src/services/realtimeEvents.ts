import type { AppNotification } from '@/services/notificationService'
import type { Pin, PinComment } from '@/services/pinService'

export interface PresenceUser {
  clientId: string
  userId: string | null
  name: string
  avatar: string | null
}

export interface CursorPayload {
  x: number
  y: number
  sx: number
  sy: number
}

export interface ClientToServerEvents {
  'project:join': (
    p: { projectId: string; versionId?: string },
    ack: (state: { users: PresenceUser[] }) => void,
  ) => void
  'project:leave': (p: { projectId: string }) => void
  'cursor:move': (p: { projectId: string } & CursorPayload) => void
  'comment:typing': (p: {
    projectId: string
    pinId: string
    typing: boolean
  }) => void
}

export interface ServerToClientEvents {
  'pin:created': (pin: Pin) => void
  'pin:status': (pin: Pin) => void
  'pin:deleted': (p: { pinId: string }) => void
  'comment:created': (comment: PinComment) => void
  'presence:state': (p: { users: PresenceUser[] }) => void
  'presence:join': (user: PresenceUser) => void
  'presence:leave': (p: { clientId: string }) => void
  'cursor:update': (p: { clientId: string } & CursorPayload) => void
  'comment:typing': (p: {
    clientId: string
    pinId: string
    typing: boolean
  }) => void
  'agent:seen': (p: { at: string }) => void
  'prototype:updated': (p: { at: string }) => void
  'notification:created': (notification: AppNotification) => void
  'admin:presence': (payload: { online: number }) => void
}
