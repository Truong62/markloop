import api from '@/axios'

export type FeatureRequestStatus =
  | 'OPEN'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'DONE'
  | 'DECLINED'

export interface FeatureRequestAuthor {
  id: string
  name: string
  avatar: string | null
}

export interface FeatureRequestItem {
  id: string
  title: string
  description: string
  images: string[]
  status: FeatureRequestStatus
  voteCount: number
  commentCount: number
  hasVoted: boolean
  author: FeatureRequestAuthor
  createdAt: string
}

export interface Comment {
  id: string
  content: string
  author: FeatureRequestAuthor
  createdAt: string
}

export interface FeatureRequestDetail extends FeatureRequestItem {
  comments: Comment[]
}

export interface CreateFeatureRequestBody {
  title: string
  description: string
  images?: string[]
}

export interface VoteResult {
  voted: boolean
  voteCount: number
}

export const featureRequestService = {
  async list(): Promise<FeatureRequestItem[]> {
    // Server already sorts by votes desc — render as returned.
    const { data } = await api.get<{ data: FeatureRequestItem[] }>(
      '/feature-requests',
    )
    return data.data
  },

  async get(id: string): Promise<FeatureRequestDetail> {
    const { data } = await api.get<FeatureRequestDetail>(
      `/feature-requests/${id}`,
    )
    return data
  },

  async create(body: CreateFeatureRequestBody): Promise<FeatureRequestItem> {
    const { data } = await api.post<FeatureRequestItem>(
      '/feature-requests',
      body,
    )
    return data
  },

  async vote(id: string): Promise<VoteResult> {
    const { data } = await api.post<VoteResult>(
      `/feature-requests/${id}/vote`,
      {},
    )
    return data
  },

  async addComment(id: string, content: string): Promise<Comment> {
    const { data } = await api.post<Comment>(
      `/feature-requests/${id}/comments`,
      { content },
    )
    return data
  },
}
