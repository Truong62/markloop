import api from '@/axios'

export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'COMMENTER'
export type InvitableRole = 'EDITOR' | 'COMMENTER'

export interface MemberUser {
  id: string
  email: string
  name: string
  avatar: string | null
}

export interface WorkspaceMember {
  id: string
  workspaceId: string
  userId: string
  role: WorkspaceRole
  createdAt: string
  user: MemberUser
}

export interface Workspace {
  id: string
  name: string
  slug: string
  description: string | null
  ownerId: string
  createdAt: string
  updatedAt: string
  members: WorkspaceMember[]
  projectCount: number
  projects?: WorkspaceProjectPreview[]
}

export interface WorkspaceProjectPreview {
  id: string
  slug: string
  name: string
  thumbnail: string | null
}

export interface CreateWorkspacePayload {
  name: string
  slug: string
  description?: string
}

export interface UpdateWorkspacePayload {
  name?: string
  description?: string | null
}

export interface InviteMemberPayload {
  email: string
  role: InvitableRole
}

export interface Invite {
  id: string
  workspaceId: string
  email: string | null
  role: WorkspaceRole
  status: string
  token: string
  isLink: boolean
  createdAt: string
}

export interface InviteMemberResult {
  member: WorkspaceMember | null
  invite: Invite | null
}

export interface WorkspaceLink {
  token: string
  url: string
  role: WorkspaceRole
}

export interface MessageResponse {
  message: string
}

export interface ListMeta {
  page: number
  limit: number
  total: number
  hasMore: boolean
}

export interface WorkspaceListParams {
  q?: string
  sort?: 'recent' | 'name'
  page?: number
  limit?: number
}

export const workspaceService = {
  async list(
    params: WorkspaceListParams = {},
  ): Promise<{ data: Workspace[]; meta: ListMeta }> {
    const { data } = await api.get<{ data: Workspace[]; meta: ListMeta }>(
      '/workspaces',
      { params },
    )
    return data
  },

  async getById(id: string): Promise<Workspace> {
    const { data } = await api.get<Workspace>(`/workspaces/${id}`)
    return data
  },

  async create(payload: CreateWorkspacePayload): Promise<Workspace> {
    const { data } = await api.post<Workspace>('/workspaces', payload)
    return data
  },

  async update(
    id: string,
    payload: UpdateWorkspacePayload,
  ): Promise<Workspace> {
    const { data } = await api.patch<Workspace>(`/workspaces/${id}`, payload)
    return data
  },

  async remove(id: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(`/workspaces/${id}`)
    return data
  },

  async inviteMember(
    id: string,
    payload: InviteMemberPayload,
  ): Promise<InviteMemberResult> {
    const { data } = await api.post<InviteMemberResult>(
      `/workspaces/${id}/members`,
      payload,
    )
    return data
  },

  async createLink(id: string, role?: InvitableRole): Promise<WorkspaceLink> {
    const { data } = await api.post<WorkspaceLink>(`/workspaces/${id}/link`, {
      role,
    })
    return data
  },

  async pendingInvites(id: string): Promise<Invite[]> {
    const { data } = await api.get<{ data: Invite[] }>(
      `/workspaces/${id}/invites`,
    )
    return data.data
  },

  async updateMemberRole(
    id: string,
    memberUserId: string,
    role: InvitableRole,
  ): Promise<WorkspaceMember> {
    const { data } = await api.patch<WorkspaceMember>(
      `/workspaces/${id}/members/${memberUserId}`,
      { role },
    )
    return data
  },

  async removeMember(
    id: string,
    memberUserId: string,
  ): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(
      `/workspaces/${id}/members/${memberUserId}`,
    )
    return data
  },

  async transferOwnership(
    id: string,
    newOwnerUserId: string,
  ): Promise<Workspace> {
    const { data } = await api.post<Workspace>(
      `/workspaces/${id}/transfer-ownership`,
      { newOwnerUserId },
    )
    return data
  },

  async leave(id: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(
      `/workspaces/${id}/members/me`,
    )
    return data
  },
}
