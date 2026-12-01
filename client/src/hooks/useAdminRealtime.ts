import { API_BASE_URL, tokenStore } from '@/axios'
import { adminService } from '@/services/adminService'
import type { ServerToClientEvents } from '@/services/realtimeEvents'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

export function useAdminRealtime() {
  // Initial snapshot over REST; the socket only pushes online-count deltas after this.
  const { data: initial } = useQuery({
    queryKey: ['admin', 'presence'],
    queryFn: () => adminService.presence(),
    staleTime: 60_000,
  })

  const [onlineCount, setOnlineCount] = useState<number | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const socket: Socket<ServerToClientEvents> = io(API_BASE_URL, {
      withCredentials: true,
      auth: (cb) => cb({ token: tokenStore.get() ?? undefined }),
    })
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))
    socket.on('admin:presence', ({ online }) => setOnlineCount(online))
    return () => void socket.disconnect()
  }, [])

  return {
    online: onlineCount ?? initial?.online ?? 0,
    onlineUserIds: new Set(initial?.userIds ?? []),
    connected,
  }
}
