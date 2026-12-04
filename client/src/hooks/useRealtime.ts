import { useAuth } from '@/contexts/auth-context'
import type { RealtimeEvent } from '@/lib/realtime-client'
import type { Pin, PinComment } from '@/services/pinService'
import {
  peerEventSchema,
  peersChannel,
  projectChannel,
  type CursorPayload,
  type PeerEvent,
  type PeerIdentity,
  type PresenceUser,
  type ProjectEvent,
} from '@/services/realtimeEvents'
import { realtimeService } from '@/services/realtimeService'
import { useCallback, useEffect, useRef, useState } from 'react'

const GUEST_DISPLAY_NAME = 'Guest'
const PRESENCE_PING_INTERVAL_MS = 20_000
const PRESENCE_TIMEOUT_MS = 45_000
const PRESENCE_GREETING_INTERVAL_MS = 2_000
const CURSOR_PUBLISH_INTERVAL_MS = 200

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
  onPinsStale?: () => void
}

export interface KnownUser {
  id: string
  name: string
  avatar?: string | null
}

export interface UseRealtime {
  others: PresenceUser[]
  cursors: Record<string, RemoteCursor>
  typingByPin: Record<string, string[]>
  emitCursor: (p: CursorPayload) => void
  emitTyping: (pinId: string, typing: boolean) => void
}

interface PeerSender {
  cursor: (position: CursorPayload) => void
  typing: (pinId: string, typing: boolean) => void
}

type PeerPayload<Type extends PeerEvent['type']> = Extract<
  PeerEvent,
  { type: Type }
>['payload']

export function useRealtime(
  projectId: string | undefined,
  opts: {
    authorName?: string
    handlers?: RealtimeHandlers
    knownUsers?: KnownUser[]
  } = {},
): UseRealtime {
  const { authorName, handlers, knownUsers = [] } = opts
  const { user } = useAuth()
  const userId = user?.id ?? null
  const name = user?.name ?? (authorName?.trim() || GUEST_DISPLAY_NAME)
  const senderRef = useRef<PeerSender | null>(null)
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  const [peers, setPeers] = useState<PeerIdentity[]>([])
  const [cursors, setCursors] = useState<Record<string, CursorPayload>>({})
  const [typingByPin, setTypingByPin] = useState<Record<string, string[]>>({})

  useEffect(() => {
    if (!projectId) return

    const clientId = crypto.randomUUID()
    const client = realtimeService.connect(projectId)
    const channel = peersChannel(projectId)
    const publish = (event: PeerEvent) => client.publish(channel, event)

    let isPresent = false
    let pingTimer: number | null = null
    const publishPing = () => {
      if (document.hidden) return
      isPresent = true
      publish({ type: 'presence:ping', payload: { clientId, userId, name } })
    }
    const publishLeave = () => {
      if (!isPresent) return
      isPresent = false
      publish({ type: 'presence:leave', payload: { clientId } })
    }
    const stopPinging = () => {
      if (pingTimer !== null) window.clearInterval(pingTimer)
      pingTimer = null
    }
    const startPinging = () => {
      stopPinging()
      if (document.hidden) return
      publishPing()
      pingTimer = window.setInterval(publishPing, PRESENCE_PING_INTERVAL_MS)
    }
    const handleVisibilityChange = () => {
      if (!document.hidden) return startPinging()
      stopPinging()
      publishLeave()
    }
    const greeting = createThrottle(publishPing, PRESENCE_GREETING_INTERVAL_MS)

    const presence = new Map<string, PeerIdentity>()
    const expiryTimers = new Map<string, number>()
    const flush = () => setPeers([...presence.values()])

    let pendingCursors: Record<string, CursorPayload> = {}
    let cursorRaf: number | null = null
    const flushCursors = () => {
      cursorRaf = null
      const batch = pendingCursors
      pendingCursors = {}
      setCursors((c) => ({ ...c, ...batch }))
    }

    const removePeer = (peerId: string) => {
      window.clearTimeout(expiryTimers.get(peerId))
      expiryTimers.delete(peerId)
      if (presence.delete(peerId)) flush()
      delete pendingCursors[peerId]
      setCursors((c) => {
        if (!(peerId in c)) return c
        const rest = { ...c }
        delete rest[peerId]
        return rest
      })
      setTypingByPin((t) => removeClient(t, peerId))
    }

    const keepPeerAlive = (peerId: string) => {
      window.clearTimeout(expiryTimers.get(peerId))
      expiryTimers.set(
        peerId,
        window.setTimeout(() => removePeer(peerId), PRESENCE_TIMEOUT_MS),
      )
    }

    const addPeer = (peer: PeerIdentity) => {
      if (presence.has(peer.clientId)) return
      presence.set(peer.clientId, peer)
      flush()
      greeting.request()
    }

    const moveCursor = (p: PeerPayload<'cursor:move'>) => {
      pendingCursors[p.clientId] = { x: p.x, y: p.y, sx: p.sx, sy: p.sy }
      if (cursorRaf === null) cursorRaf = requestAnimationFrame(flushCursors)
    }

    const setPeerTyping = (p: PeerPayload<'comment:typing'>) => {
      setTypingByPin((t) => {
        const set = new Set(t[p.pinId] ?? [])
        if (p.typing) set.add(p.clientId)
        else set.delete(p.clientId)
        return { ...t, [p.pinId]: [...set] }
      })
    }

    const handlePeerEvent = (event: RealtimeEvent) => {
      const parsed = peerEventSchema.safeParse(event)
      if (!parsed.success) return
      const peerEvent = parsed.data
      const peerId = peerEvent.payload.clientId
      if (peerId === clientId) return
      if (peerEvent.type === 'presence:leave') return removePeer(peerId)
      keepPeerAlive(peerId)
      if (peerEvent.type === 'presence:ping') return addPeer(peerEvent.payload)
      if (peerEvent.type === 'cursor:move') return moveCursor(peerEvent.payload)
      setPeerTyping(peerEvent.payload)
    }

    let latestCursor: CursorPayload | null = null
    const cursorThrottle = createThrottle(() => {
      if (!latestCursor) return
      publish({ type: 'cursor:move', payload: { ...latestCursor, clientId } })
    }, CURSOR_PUBLISH_INTERVAL_MS)
    senderRef.current = {
      cursor: (position) => {
        latestCursor = position
        cursorThrottle.request()
      },
      typing: (pinId, typing) =>
        publish({
          type: 'comment:typing',
          payload: { clientId, pinId, typing },
        }),
    }

    client.subscribe(projectChannel(projectId), (event) =>
      dispatchProjectEvent(event, handlersRef.current),
    )
    client.subscribe(channel, handlePeerEvent, startPinging)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pagehide', publishLeave)

    return () => {
      senderRef.current = null
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', publishLeave)
      stopPinging()
      greeting.cancel()
      cursorThrottle.cancel()
      for (const timer of expiryTimers.values()) window.clearTimeout(timer)
      if (cursorRaf !== null) cancelAnimationFrame(cursorRaf)
      publishLeave()
      client.close()
      setPeers([])
      setCursors({})
      setTypingByPin({})
    }
  }, [projectId, userId, name])

  const emitCursor = useCallback((p: CursorPayload) => {
    senderRef.current?.cursor(p)
  }, [])
  const emitTyping = useCallback((pinId: string, typing: boolean) => {
    senderRef.current?.typing(pinId, typing)
  }, [])

  const apiUsers = user ? [user, ...knownUsers] : knownUsers

  return {
    others: peers.map((peer) => identifyPeer(peer, apiUsers)),
    cursors: toRemoteCursors(cursors, peers, apiUsers),
    typingByPin,
    emitCursor,
    emitTyping,
  }
}

function identifyPeer(peer: PeerIdentity, apiUsers: KnownUser[]): PresenceUser {
  const known = apiUsers.find((apiUser) => apiUser.id === peer.userId)
  return {
    ...peer,
    name: known?.name ?? peer.name,
    avatar: known?.avatar ?? null,
  }
}

function toRemoteCursors(
  cursors: Record<string, CursorPayload>,
  peers: PeerIdentity[],
  apiUsers: KnownUser[],
): Record<string, RemoteCursor> {
  const remoteCursors: Record<string, RemoteCursor> = {}
  for (const [peerId, position] of Object.entries(cursors)) {
    const peer = peers.find((candidate) => candidate.clientId === peerId) ?? {
      clientId: peerId,
      userId: null,
      name: '',
    }
    remoteCursors[peerId] = { ...position, user: identifyPeer(peer, apiUsers) }
  }
  return remoteCursors
}

function dispatchProjectEvent(
  event: RealtimeEvent,
  handlers: RealtimeHandlers | undefined,
): void {
  if (event.truncated) return handlers?.onPinsStale?.()
  const projectEvent = event as ProjectEvent
  switch (projectEvent.type) {
    case 'pin:created':
      return handlers?.onPinCreated?.(projectEvent.payload)
    case 'pin:status':
      return handlers?.onPinStatus?.(projectEvent.payload)
    case 'pin:deleted':
      return handlers?.onPinDeleted?.(projectEvent.payload.pinId)
    case 'comment:created':
      return handlers?.onCommentCreated?.(projectEvent.payload)
    case 'agent:seen':
      return handlers?.onAgentSeen?.(projectEvent.payload.at)
    case 'prototype:updated':
      return handlers?.onPrototypeUpdated?.(projectEvent.payload.at)
  }
}

function createThrottle(run: () => void, intervalMs: number) {
  let timer: number | null = null
  let ranAt = 0
  const fire = () => {
    timer = null
    ranAt = Date.now()
    run()
  }
  return {
    request() {
      if (timer !== null) return
      const wait = ranAt + intervalMs - Date.now()
      timer = window.setTimeout(fire, Math.max(0, wait))
    },
    cancel() {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
    },
  }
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
