import api, { getRefreshedSession, tokenStore } from '@/axios'
import {
  createRealtimeClient,
  type RealtimeClient,
  type RealtimeToken,
} from '@/lib/realtime-client'
import axios from 'axios'

const REALTIME_OFF_STATUSES = new Set([403, 404, 503])

async function refreshSessionIfLoggedIn(): Promise<void> {
  if (!tokenStore.get()) return
  await getRefreshedSession().catch(() => undefined)
}

async function fetchToken(projectId?: string): Promise<RealtimeToken | null> {
  await refreshSessionIfLoggedIn()
  try {
    const { data } = await api.post<RealtimeToken>('/realtime/token', {
      projectId,
    })
    return data
  } catch (error) {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined
    if (status !== undefined && REALTIME_OFF_STATUSES.has(status)) return null
    throw error
  }
}

export const realtimeService = {
  connect(projectId?: string): RealtimeClient {
    const client = createRealtimeClient({
      fetchToken: () => fetchToken(projectId),
      WebSocketImpl: WebSocket,
    })
    void client.connect()
    return client
  },
}
