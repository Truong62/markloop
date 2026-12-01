import api from '@/axios'
import type { MessageResponse } from '@/services/workspaceService'

export type ProjectSourceType = 'URL' | 'HTML' | 'AI'
export type ProjectVisibility = 'PUBLIC' | 'PRIVATE'

export interface ProjectOwner {
  id: string
  email?: string
  name: string
  avatar: string | null
}

export interface ProjectWorkspaceRef {
  id: string
  name: string
  slug: string
}

export type ProjectMemberRole = 'EDITOR' | 'COMMENTER'

export interface ProjectMember {
  id: string
  projectId: string
  userId: string
  role: ProjectMemberRole
  createdAt: string
  user: ProjectOwner
}

export interface ProjectInvite {
  id: string
  projectId: string | null
  email: string | null
  role: string
  status: string
  token: string
  isLink: boolean
  createdAt: string
}

export interface ProjectInviteResult {
  member: ProjectMember | null
  invite: ProjectInvite | null
}

export interface ProjectLink {
  token: string
  url: string
  role: string
}

export interface Project {
  id: string
  slug: string
  name: string
  sourceType: ProjectSourceType
  prototypeUrl: string
  cssUrl: string | null
  scssUrl: string | null
  cssLang: 'css' | 'scss' | null
  originalUrl: string | null
  thumbnail: string | null
  enabled: boolean
  // Project-level auto-fix gate (default true). Owner toggles in Settings.
  allowAutoFix: boolean
  // When true, new versions are auto-approved + published live, skipping review (default false).
  autoApprove: boolean
  visibility: ProjectVisibility
  mcpSeenAt?: string | null
  workspaceId: string | null
  ownerId: string | null
  createdAt: string
  updatedAt: string
  owner: ProjectOwner | null
  workspace: ProjectWorkspaceRef | null
  members: ProjectMember[]
  myRole?: EffectiveRole
  stats?: ProjectStats
}

export interface ProjectStats {
  open: number
  total: number
  auto: number
  decide: number
}

export type EffectiveRole = 'OWNER' | 'EDITOR' | 'COMMENTER' | 'NONE'

interface CreateProjectBase {
  name: string
  slug: string
  visibility: ProjectVisibility
  workspaceId?: string | null
}

export interface SourcePayload {
  html: string
  css?: string | null
  scss?: string | null
  cssLang?: 'css' | 'scss' | null
}

export interface ProjectSource {
  html: string
  css: string
  scss: string | null
  cssLang: 'css' | 'scss' | null
}

export type CreateProjectPayload = CreateProjectBase &
  (
    | { sourceType: 'URL'; prototypeUrl: string }
    | ({ sourceType: 'HTML' } & SourcePayload)
    | { sourceType: 'AI' }
  )

export interface UpdateProjectPayload {
  name?: string
  visibility?: ProjectVisibility
  enabled?: boolean
  allowAutoFix?: boolean
  autoApprove?: boolean
  workspaceId?: string | null
}

export interface ListMeta {
  page: number
  limit: number
  total: number
  hasMore: boolean
}

export interface ProjectListParams {
  workspaceId?: string
  q?: string
  filter?: 'all' | 'todo' | 'done'
  sort?: 'recent' | 'name' | 'pins'
  page?: number
  limit?: number
}

// Preflight verdict for a pasted URL, before a project is created from it.
export interface SourceValidation {
  ok: boolean
  // Machine reason when ok:false — mirrors the server enum (project.model.ts):
  // 'unreachable' | 'blocked' | 'not_html' | 'too_large' | 'timeout'.
  reason?: string
  // Page <title> when the server could read it — used to name the project.
  title?: string
}

export const projectService = {
  async list(
    params: ProjectListParams = {},
  ): Promise<{ data: Project[]; meta: ListMeta }> {
    const { data } = await api.get<{ data: Project[]; meta: ListMeta }>(
      '/projects',
      { params },
    )
    return data
  },

  async getById(id: string): Promise<Project> {
    const { data } = await api.get<Project>(`/projects/${id}`)
    return data
  },

  async getBySlug(slug: string): Promise<Project> {
    const { data } = await api.get<Project>(`/projects/by-slug/${slug}`)
    return data
  },

  async getSource(id: string): Promise<ProjectSource> {
    const { data } = await api.get<ProjectSource>(`/projects/${id}/source`)
    return data
  },

  async create(payload: CreateProjectPayload): Promise<Project> {
    const { data } = await api.post<Project>('/projects', payload)
    return data
  },

  // Preflight a URL before creating a project from it. Returns { ok } and, when
  // the site can't be loaded, a machine `reason`; may also return the page title.
  async validateSource(url: string): Promise<SourceValidation> {
    const { data } = await api.post<SourceValidation>(
      '/projects/validate-source',
      { url },
    )
    return data
  },

  async update(id: string, payload: UpdateProjectPayload): Promise<Project> {
    const { data } = await api.patch<Project>(`/projects/${id}`, payload)
    return data
  },

  async remove(id: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(`/projects/${id}`)
    return data
  },

  async inviteMember(
    id: string,
    payload: { email: string; role: ProjectMemberRole },
  ): Promise<ProjectInviteResult> {
    const { data } = await api.post<ProjectInviteResult>(
      `/projects/${id}/members`,
      payload,
    )
    return data
  },

  async createLink(id: string, role?: ProjectMemberRole): Promise<ProjectLink> {
    const { data } = await api.post<ProjectLink>(`/projects/${id}/link`, {
      role,
    })
    return data
  },

  async pendingInvites(id: string): Promise<ProjectInvite[]> {
    const { data } = await api.get<{ data: ProjectInvite[] }>(
      `/projects/${id}/invites`,
    )
    return data.data
  },

  async updateMemberRole(
    id: string,
    memberUserId: string,
    role: ProjectMemberRole,
  ): Promise<ProjectMember> {
    const { data } = await api.patch<ProjectMember>(
      `/projects/${id}/members/${memberUserId}`,
      { role },
    )
    return data
  },

  async removeMember(
    id: string,
    memberUserId: string,
  ): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(
      `/projects/${id}/members/${memberUserId}`,
    )
    return data
  },
}
