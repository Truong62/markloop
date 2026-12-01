import api from '@/axios'
import type { MessageResponse } from '@/services/workspaceService'

export type NotificationType =
  | 'PIN_CREATED'
  | 'COMMENT_CREATED'
  | 'MENTIONED'
  | 'AI_DONE'
  | 'AI_FAILED'

export interface NotificationActor {
  id: string
  name: string
  avatar: string | null
}

export interface AppNotification {
  id: string
  type: NotificationType
  userId: string
  projectId: string
  pinId: string | null
  actorId: string | null
  actorName: string | null
  readAt: string | null
  createdAt: string
  actor: NotificationActor | null
  project: { id: string; slug: string; name: string }
  pin: { id: string; text: string } | null
}

export interface NotificationListResponse {
  data: AppNotification[]
  unreadCount: number
  nextCursor: string | null
}

export const notificationService = {
  async list(params?: {
    cursor?: string
    limit?: number
  }): Promise<NotificationListResponse> {
    const { data } = await api.get<NotificationListResponse>('/notifications', {
      params,
    })
    return data
  },

  async markRead(id: string): Promise<MessageResponse> {
    const { data } = await api.patch<MessageResponse>(
      `/notifications/${id}/read`,
    )
    return data
  },

  async markUnread(id: string): Promise<MessageResponse> {
    const { data } = await api.patch<MessageResponse>(
      `/notifications/${id}/unread`,
    )
    return data
  },

  async markAllRead(): Promise<MessageResponse> {
    const { data } = await api.patch<MessageResponse>('/notifications/read-all')
    return data
  },
}
