import { API_BASE_URL, getRefreshedSession, tokenStore } from '@/axios'
import { useAuth } from '@/contexts/auth-context'
import {
  notificationService,
  type AppNotification,
} from '@/services/notificationService'
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@/services/realtimeEvents'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { io, type Socket } from 'socket.io-client'

const PAGE_SIZE = 20

interface NotificationsState {
  notifications: AppNotification[]
  unreadCount: number
  hasMore: boolean
  loadingMore: boolean
  loadMore: () => void
  markRead: (notification: AppNotification) => void
  markUnread: (notification: AppNotification) => void
  markAllRead: () => void
}

const NotificationsContext = createContext<NotificationsState | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const userId = user?.id

  useEffect(() => {
    if (!userId) return

    let disposed = false
    // Mirror of the synced notification ids so `notification:created` can tell a
    // genuinely new notification from a realtime echo of one we already have —
    // only new ones may bump unreadCount.
    const knownIds = new Set<string>()
    const sync = async () => {
      try {
        const page = await notificationService.list({ limit: PAGE_SIZE })
        if (disposed) return
        knownIds.clear()
        for (const n of page.data) knownIds.add(n.id)
        setNotifications(page.data)
        setUnreadCount(page.unreadCount)
        setNextCursor(page.nextCursor)
      } catch {
        // Fail silently; the next reconnect will re-sync
      }
    }

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      API_BASE_URL,
      {
        withCredentials: true,
        // The in-memory token may have expired while the tab slept — refresh the session
        // first so the handshake isn't silently downgraded to guest. On a transient
        // refresh failure fall back to whatever token is currently in store.
        auth: (cb) => {
          const respond = () => cb({ token: tokenStore.get() ?? undefined })
          if (!tokenStore.get()) return respond()
          getRefreshedSession().then(respond).catch(respond)
        },
      },
    )

    socket.on('connect', () => void sync())
    socket.on('notification:created', (notification) => {
      const isNew = !knownIds.has(notification.id)
      knownIds.add(notification.id)
      setNotifications((prev) => [
        notification,
        ...prev.filter((n) => n.id !== notification.id),
      ])
      if (isNew) setUnreadCount((count) => count + 1)
    })

    return () => {
      disposed = true
      socket.disconnect()
      setNotifications([])
      setUnreadCount(0)
      setNextCursor(null)
    }
  }, [userId])

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    notificationService
      .list({ cursor: nextCursor, limit: PAGE_SIZE })
      .then((page) => {
        setNotifications((prev) => {
          const seen = new Set(prev.map((n) => n.id))
          return [...prev, ...page.data.filter((n) => !seen.has(n.id))]
        })
        setUnreadCount(page.unreadCount)
        setNextCursor(page.nextCursor)
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false))
  }, [nextCursor, loadingMore])

  const markRead = useCallback((notification: AppNotification) => {
    if (notification.readAt) return
    const readAt = new Date().toISOString()
    setNotifications((prev) =>
      prev.map((n) => (n.id === notification.id ? { ...n, readAt } : n)),
    )
    setUnreadCount((count) => Math.max(0, count - 1))
    void notificationService.markRead(notification.id).catch(() => {
      // Revert the optimistic change — the notification was unread before (guarded above).
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, readAt: null } : n,
        ),
      )
      setUnreadCount((count) => count + 1)
    })
  }, [])

  const markUnread = useCallback((notification: AppNotification) => {
    if (!notification.readAt) return
    setNotifications((prev) =>
      prev.map((n) => (n.id === notification.id ? { ...n, readAt: null } : n)),
    )
    setUnreadCount((count) => count + 1)
    void notificationService.markUnread(notification.id).catch(() => {
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id ? { ...n, readAt: notification.readAt } : n,
        ),
      )
      setUnreadCount((count) => Math.max(0, count - 1))
    })
  }, [])

  const markAllRead = useCallback(() => {
    const readAt = new Date().toISOString()
    const flippedIds = new Set(
      notifications.filter((n) => !n.readAt).map((n) => n.id),
    )
    setNotifications((prev) =>
      prev.map((n) => (flippedIds.has(n.id) ? { ...n, readAt } : n)),
    )
    setUnreadCount(0)
    void notificationService.markAllRead().catch(() => {
      // Revert only the items this call flipped — a snapshot restore would
      // discard notifications that arrived over the socket in the meantime.
      setNotifications((prev) =>
        prev.map((n) => (flippedIds.has(n.id) ? { ...n, readAt: null } : n)),
      )
      setUnreadCount((count) => count + flippedIds.size)
    })
  }, [notifications])

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        hasMore: nextCursor !== null,
        loadingMore,
        loadMore,
        markRead,
        markUnread,
        markAllRead,
      }}>
      {children}
    </NotificationsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications(): NotificationsState {
  const context = useContext(NotificationsContext)
  if (!context) {
    throw new Error(
      'useNotifications must be used within a NotificationsProvider',
    )
  }
  return context
}
