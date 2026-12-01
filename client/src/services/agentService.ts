import api from '@/axios'

export interface ProjectAgent {
  id: string
  label: string | null
  prefix: string
  lastUsedAt: string | null
  online: boolean
}

export const agentService = {
  async list(projectId: string): Promise<ProjectAgent[]> {
    const { data } = await api.get<{ data: ProjectAgent[] }>(
      `/projects/${projectId}/agents`,
    )
    return data.data
  },
}
