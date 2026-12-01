import { API_BASE_URL, getRefreshedSession, tokenStore } from '@/axios'
import type { Pin, PinComment } from '@/services/pinService'
import type {
  ClientToServerEvents,
  CursorPayload,
  PresenceUser,
  ServerToClientEvents,
} from '@/services/realtimeEvents'
import { useCallback, useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

type RtSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export interface RemoteCursor extends CursorPayload {
  user: PresenceUser
}

export interface RealtimeHandlers {
  onPinCreated?: (pin: Pin) => void
  onPinStatus?: (pin: Pin) => void
  onPinDeleted?: (pinId: string) => void
  onCommentCreated?: (comment: PinComment) => void
  onAgentSeen?: (at: string) => void
  onPrototypeUpdated?: (at: string) => void
}

export interface UseRealtime {
  others: PresenceUser[]
  cursors: Record<string, RemoteCursor>
  typingByPin: Record<string, string[]>
  emitCursor: (p: CursorPayload) => void
  emitTyping: (pinId: string, typing: boolean) => void
}

export function useRealtime(
  projectId: string | undefined,
  opts: { authorName?: string; handlers?: RealtimeHandlers } = {},
): UseRealtime {
  const { authorName, handlers } = opts
  const socketRef = useRef<RtSocket | null>(null)
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  const [others, setOthers] = useState<PresenceUser[]>([])
  const [cursors, setCursors] = useState<Record<string, RemoteCursor>>({})
  const [typingByPin, setTypingByPin] = useState<Record<string, string[]>>({})

  useEffect(() => {
    if (!projectId) return

    const socket: RtSocket = io(API_BASE_URL, {
      withCredentials: true,
      // The in-memory token may have expired while the tab slept (the server then silently
      // downgrades the socket to guest). Refresh the session first when we have one; on a
      // transient refresh failure fall back to whatever token is currently in store.
      auth: (cb) => {
        const respond = () =>
          cb({ token: tokenStore.get() ?? undefined, authorName })
        if (!tokenStore.get()) return respond()
        getRefreshedSession().then(respond).catch(respond)
      },
    })
    socketRef.current = socket

    const presence = new Map<string, PresenceUser>()
    const flush = () => setOthers([...presence.values()])

    // Cursor updates arrive far faster than the display refreshes (one event per remote
    // mousemove, per peer). Coalesce them: accumulate in a buffer and apply one setCursors
    // per animation frame instead of one re-render per event.
    let pendingCursors: Record<string, RemoteCursor> = {}
    let cursorRaf: number | null = null
    const flushCursors = () => {
      cursorRaf = null
      const batch = pendingCursors
      pendingCursors = {}
      setCursors((c) => ({ ...c, ...batch }))
    }

    // An empty join ack while we hold a token means the handshake was downgraded to guest
    // (stale token) or access was denied — a successful join always includes ourselves.
    // Refresh once and reconnect so the handshake re-runs with a valid token.
    let joinRetried = false
    let disposed = false

    socket.on('connect', () => {
      socket.emit('project:join', { projectId }, ({ users }) => {
        if (users.length === 0 && !joinRetried && tokenStore.get()) {
          joinRetried = true
          getRefreshedSession()
            .then(() => {
              // The effect may have cleaned up while the refresh was in flight —
              // reconnecting then would leave a ghost socket nothing ever closes.
              if (!disposed) socket.disconnect().connect()
            })
            .catch(() => {
              // Session really is gone (or a transient failure) — stay as-is.
            })
          return
        }
        presence.clear()
        for (const u of users)
          if (u.clientId !== socket.id) presence.set(u.clientId, u)
        flush()
      })
    })

    socket.on('presence:join', (u) => {
      if (u.clientId === socket.id) return
      presence.set(u.clientId, u)
      flush()
    })
    socket.on('presence:leave', ({ clientId }) => {
      presence.delete(clientId)
      flush()
      // Drop any buffered update too, or the next frame would resurrect the cursor.
      delete pendingCursors[clientId]
      setCursors((c) => {
        if (!(clientId in c)) return c
        const rest = { ...c }
        delete rest[clientId]
        return rest
      })
      setTypingByPin((t) => removeClient(t, clientId))
    })

    socket.on('cursor:update', (p) => {
      const user = presence.get(p.clientId) ?? {
        clientId: p.clientId,
        userId: null,
        name: '',
        avatar: null,
      }
      pendingCursors[p.clientId] = { x: p.x, y: p.y, sx: p.sx, sy: p.sy, user }
      if (cursorRaf === null) cursorRaf = requestAnimationFrame(flushCursors)
    })

    socket.on('comment:typing', ({ clientId, pinId, typing }) => {
      setTypingByPin((t) => {
        const set = new Set(t[pinId] ?? [])
        if (typing) set.add(clientId)
        else set.delete(clientId)
        return { ...t, [pinId]: [...set] }
      })
    })

    socket.on('pin:created', (pin) => handlersRef.current?.onPinCreated?.(pin))
    socket.on('pin:status', (pin) => handlersRef.current?.onPinStatus?.(pin))
    socket.on('pin:deleted', ({ pinId }) =>
      handlersRef.current?.onPinDeleted?.(pinId),
    )
    socket.on('comment:created', (c) =>
      handlersRef.current?.onCommentCreated?.(c),
    )
    socket.on('agent:seen', ({ at }) => handlersRef.current?.onAgentSeen?.(at))
    socket.on('prototype:updated', ({ at }) =>
      handlersRef.current?.onPrototypeUpdated?.(at),
    )

    return () => {
      disposed = true
      socket.emit('project:leave', { projectId })
      socket.disconnect()
      socketRef.current = null
      if (cursorRaf !== null) cancelAnimationFrame(cursorRaf)
      setOthers([])
      setCursors({})
      setTypingByPin({})
    }
  }, [projectId, authorName])

  const emitCursor = useCallback(
    (p: CursorPayload) => {
      if (projectId) socketRef.current?.emit('cursor:move', { projectId, ...p })
    },
    [projectId],
  )
  const emitTyping = useCallback(
    (pinId: string, typing: boolean) => {
      if (projectId)
        socketRef.current?.emit('comment:typing', { projectId, pinId, typing })
    },
    [projectId],
  )

  return { others, cursors, typingByPin, emitCursor, emitTyping }
}

function removeClient(
  map: Record<string, string[]>,
  clientId: string,
): Record<string, string[]> {
  const next: Record<string, string[]> = {}
  for (const [pinId, ids] of Object.entries(map)) {
    next[pinId] = ids.filter((id) => id !== clientId)
  }
  return next
}
