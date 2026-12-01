import api, { API_BASE_URL, tokenStore } from '@/axios'
import type { Mention } from '@/lib/mentions'
import type { MessageResponse } from '@/services/workspaceService'

export type { Mention } from '@/lib/mentions'

export type PinStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'APPLIED'
  | 'VERIFIED'
  | 'REOPENED'

export type PinAiStatus =
  | 'QUEUED'
  | 'WORKING'
  | 'FINISHING'
  | 'NEEDS_INFO'
  | 'APPLIED'
  | 'FAILED'

export interface PinAuthor {
  id: string
  name: string
  avatar: string | null
}

export interface PinAnchor {
  selector: string
  x: number
  y: number
  w: number
  h: number
  px: number
  py: number
  elementText?: string
}

export interface PinComment {
  id: string
  pinId: string
  parentCommentId: string | null
  authorId: string | null
  authorName: string | null
  text: string
  imageUrl: string | null
  kind: string
  versionLabel: string | null
  mentions: Mention[] | null
  createdAt: string
  author: PinAuthor | null
}

export interface Pin {
  id: string
  projectId: string
  versionId: string | null
  authorId: string | null
  authorName: string | null
  text: string
  status: PinStatus
  url: string | null
  anchor: PinAnchor | null
  tag: string | null
  intentTags: string[] | null
  mentions: Mention[] | null
  snapshotUrl: string | null
  clarityScore: number | null
  imageUrl: string | null
  // Per-pin auto-fix opt-in: null = unset (not eligible), true = opted in, false = opted out.
  autoFix: boolean | null
  aiStatus?: PinAiStatus | null
  aiStatusNote?: string | null
  aiStatusAt?: string | null
  createdAt: string
  updatedAt: string
  author: PinAuthor | null
  comments: PinComment[]
}

export interface CreatePinPayload {
  text: string
  anchor: PinAnchor
  url?: string
  tag?: string
  versionId?: string
  imageUrl?: string
  anonymous?: boolean
  // Opt this feedback into the unattended auto-fix loop.
  autoFix?: boolean
  mentions?: Mention[]
}

export interface CreateCommentPayload {
  text: string
  parentCommentId?: string
  imageUrl?: string
  anonymous?: boolean
  mentions?: Mention[]
}

export function prototypeUrl(projectId: string, cacheBust?: number): string {
  // The iframe loads via a plain browser GET, so it can't send the in-memory access
  // token via the Authorization header. Pass the token in the query so the server can
  // identify the owner/member (needed for Private projects). The server sets
  // Referrer-Policy: no-referrer so the token doesn't leak out.
  const base = `${API_BASE_URL}/projects/${projectId}/prototype`
  const token = tokenStore.get()
  const params = new URLSearchParams()
  if (token) params.set('token', token)
  // Bumped when a new version publishes (realtime) so the iframe URL changes and reloads with fresh HTML/CSS.
  if (cacheBust) params.set('v', String(cacheBust))
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}

export const pinService = {
  async list(projectId: string): Promise<Pin[]> {
    const { data } = await api.get<{ data: Pin[] }>(
      `/projects/${projectId}/pins`,
    )
    return data.data
  },

  async create(projectId: string, payload: CreatePinPayload): Promise<Pin> {
    const { data } = await api.post<Pin>(`/projects/${projectId}/pins`, payload)
    return data
  },

  async updateStatus(pinId: string, status: PinStatus): Promise<Pin> {
    const { data } = await api.patch<Pin>(`/pins/${pinId}/status`, { status })
    return data
  },

  async updateText(pinId: string, text: string): Promise<Pin> {
    const { data } = await api.patch<Pin>(`/pins/${pinId}`, { text })
    return data
  },

  async setTags(pinId: string, tags: string[]): Promise<Pin> {
    const { data } = await api.patch<Pin>(`/pins/${pinId}/tags`, { tags })
    return data
  },

  async setAiStatus(
    pinId: string,
    status: PinAiStatus,
    note?: string,
  ): Promise<Pin> {
    const { data } = await api.patch<Pin>(`/pins/${pinId}/ai-status`, {
      status,
      note,
    })
    return data
  },

  async remove(pinId: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(`/pins/${pinId}`)
    return data
  },

  async addComment(
    pinId: string,
    payload: CreateCommentPayload,
  ): Promise<PinComment> {
    const { data } = await api.post<PinComment>(
      `/pins/${pinId}/comments`,
      payload,
    )
    return data
  },

  async updateComment(commentId: string, text: string): Promise<PinComment> {
    const { data } = await api.patch<PinComment>(`/comments/${commentId}`, {
      text,
    })
    return data
  },

  async deleteComment(commentId: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(`/comments/${commentId}`)
    return data
  },
}
