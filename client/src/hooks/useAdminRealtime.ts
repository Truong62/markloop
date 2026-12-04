import { adminService } from '@/services/adminService'
import { useQuery } from '@tanstack/react-query'

const PRESENCE_POLL_INTERVAL_MS = 30_000

export function useAdminRealtime() {
  const { data, isSuccess } = useQuery({
    queryKey: ['admin', 'presence'],
    queryFn: () => adminService.presence(),
    staleTime: PRESENCE_POLL_INTERVAL_MS,
    refetchInterval: PRESENCE_POLL_INTERVAL_MS,
  })

  return {
    online: data?.online ?? 0,
    onlineUserIds: new Set(data?.userIds ?? []),
    connected: isSuccess,
  }
}
