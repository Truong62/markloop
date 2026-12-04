import type { AppNotification } from '@/services/notificationService'
import type { Pin, PinComment } from '@/services/pinService'
import { z } from 'zod'

const PEER_NAME_MAX_LENGTH = 100

const peerIdentitySchema = z.object({
  clientId: z.string(),
  userId: z.string().nullable(),
  name: z.string().max(PEER_NAME_MAX_LENGTH),
})

const cursorSchema = z.object({
  x: z.number(),
  y: z.number(),
  sx: z.number(),
  sy: z.number(),
})

export const peerEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('presence:ping'), payload: peerIdentitySchema }),
  z.object({
    type: z.literal('presence:leave'),
    payload: z.object({ clientId: z.string() }),
  }),
  z.object({
    type: z.literal('cursor:move'),
    payload: cursorSchema.extend({ clientId: z.string() }),
  }),
  z.object({
    type: z.literal('comment:typing'),
    payload: z.object({
      clientId: z.string(),
      pinId: z.string(),
      typing: z.boolean(),
    }),
  }),
])

export type PeerIdentity = z.infer<typeof peerIdentitySchema>
export interface PresenceUser extends PeerIdentity {
  avatar: string | null
}
export type CursorPayload = z.infer<typeof cursorSchema>
export type PeerEvent = z.infer<typeof peerEventSchema>

export type ProjectEvent =
  | { type: 'pin:created' | 'pin:status'; payload: Pin }
  | { type: 'pin:deleted'; payload: { pinId: string } }
  | { type: 'comment:created'; payload: PinComment }
  | { type: 'prototype:updated' | 'agent:seen'; payload: { at: string } }

export interface UserEvent {
  type: 'notification:created'
  payload: AppNotification
}

export const projectChannel = (projectId: string): string =>
  `/markloop/project/${projectId}`

export const peersChannel = (projectId: string): string =>
  `/markloop/peers/${projectId}`

export const userChannel = (userId: string): string =>
  `/markloop/user/${userId}`
