import api from '@/axios'

export interface AcceptInviteResult {
  type: 'workspace' | 'project'
  workspaceId: string | null
  projectId: string | null
  slug: string | null
}

export const inviteService = {
  async accept(token: string): Promise<AcceptInviteResult> {
    const { data } = await api.post<AcceptInviteResult>('/invites/accept', {
      token,
    })
    return data
  },
}
