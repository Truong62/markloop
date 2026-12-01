import api from '@/axios'
import type { MessageResponse } from '@/services/workspaceService'

export type ApiKeyScope = 'PROJECT' | 'OWNER' | 'MASTER'

export interface ApiKey {
  id: string
  prefix: string
  label: string | null
  scope: ApiKeyScope
  projectId: string | null
  isGateway: boolean
  toolCalls: number
  bytesProcessed: number
  lastUsedAt: string | null
  createdAt: string
}

export interface ApiKeyCreated extends ApiKey {
  key: string
}

// Ensure/rotate gateway: secret is ONLY present when just created/rotated (created=true) → null when it already exists.
export interface GatewayEnsured extends ApiKey {
  key: string | null
  created: boolean
}

export interface CreateApiKeyPayload {
  label?: string
  scope: 'PROJECT' | 'OWNER'
  projectId?: string
}

export const apiKeyService = {
  async list(): Promise<ApiKey[]> {
    const { data } = await api.get<{ data: ApiKey[] }>('/api-keys')
    return data.data
  },

  async create(payload: CreateApiKeyPayload): Promise<ApiKeyCreated> {
    const { data } = await api.post<ApiKeyCreated>('/api-keys', payload)
    return data
  },

  async revoke(id: string): Promise<MessageResponse> {
    const { data } = await api.delete<MessageResponse>(`/api-keys/${id}`)
    return data
  },

  // User's MCP gateway key (null if not yet created).
  async getGateway(): Promise<ApiKey | null> {
    const { data } = await api.get<{ gateway: ApiKey | null }>(
      '/api-keys/gateway',
    )
    return data.gateway
  },

  // Create-if-absent gateway key (secret returned only when just created).
  async ensureGateway(): Promise<GatewayEnsured> {
    const { data } = await api.post<GatewayEnsured>('/api-keys/gateway')
    return data
  },

  // Rotate the gateway secret (old key dies immediately).
  async rotateGateway(): Promise<GatewayEnsured> {
    const { data } = await api.post<GatewayEnsured>('/api-keys/gateway/rotate')
    return data
  },
}
