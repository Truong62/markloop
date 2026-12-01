import api from '@/axios'

export type VersionStatus = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'DENIED'

export interface VersionAuthor {
  id: string
  name: string
  avatar: string | null
}

export interface Version {
  id: string
  projectId: string
  n: number
  name: string | null
  status: VersionStatus
  htmlUrl: string | null
  htmlHash: string | null
  cssUrl: string | null
  scssUrl: string | null
  cssLang: 'css' | 'scss' | null
  authorId: string | null
  reviewedById: string | null
  reviewedAt: string | null
  reviewNote: string | null
  createdAt: string
  author: VersionAuthor | null
  reviewedBy: VersionAuthor | null
}

export interface CreateVersionPayload {
  name?: string
  html?: string
  css?: string
  scss?: string
  cssLang?: 'css' | 'scss'
}

export const versionService = {
  async list(projectId: string): Promise<Version[]> {
    const { data } = await api.get<{ data: Version[] }>(
      `/projects/${projectId}/versions`,
    )
    return data.data
  },

  async create(
    projectId: string,
    payload: CreateVersionPayload = {},
  ): Promise<Version> {
    const { data } = await api.post<Version>(
      `/projects/${projectId}/versions`,
      payload,
    )
    return data
  },

  async submit(versionId: string): Promise<Version> {
    const { data } = await api.post<Version>(`/versions/${versionId}/submit`)
    return data
  },

  async approve(versionId: string, note?: string): Promise<Version> {
    const { data } = await api.post<Version>(`/versions/${versionId}/approve`, {
      note,
    })
    return data
  },

  async deny(versionId: string, note?: string): Promise<Version> {
    const { data } = await api.post<Version>(`/versions/${versionId}/deny`, {
      note,
    })
    return data
  },

  async rollback(versionId: string): Promise<Version> {
    const { data } = await api.post<Version>(`/versions/${versionId}/rollback`)
    return data
  },
}
