const WEBSOCKET_PROTOCOL = 'aws-appsync-event-ws'
const AUTH_PROTOCOL_PREFIX = 'header-'
const REALTIME_PATH = '/event/realtime'
const DEFAULT_CONNECTION_TIMEOUT_MS = 300_000
const RECONNECT_BASE_DELAY_MS = 1_000
const RECONNECT_MAX_DELAY_MS = 30_000
const UNAVAILABLE_RETRY_DELAY_MS = 5 * 60_000
const TOKEN_REFRESH_MARGIN_MS = 5 * 60_000
const MIN_TOKEN_REFRESH_DELAY_MS = 60_000

export interface RealtimeToken {
  token: string
  httpDomain: string
  realtimeDomain: string
  expiresAt: string
}

export interface RealtimeEvent {
  type: string
  payload: unknown
  truncated?: true
}

export interface RealtimeSocket {
  addEventListener(type: 'open' | 'close', listener: () => void): void
  addEventListener(
    type: 'message',
    listener: (message: { data: unknown }) => void,
  ): void
  send(data: string): void
  close(): void
}

export interface RealtimeClientDeps {
  fetchToken: () => Promise<RealtimeToken | null>
  WebSocketImpl: new (url: string, protocols: string[]) => RealtimeSocket
}

export interface RealtimeClient {
  connect: () => Promise<void>
  subscribe: (
    channel: string,
    onEvent: (event: RealtimeEvent) => void,
    onSubscribed?: () => void,
  ) => () => void
  publish: (channel: string, event: RealtimeEvent) => void
  close: () => void
}

interface Subscription {
  channel: string
  onEvent: (event: RealtimeEvent) => void
  onSubscribed?: () => void
}

type Timer = ReturnType<typeof setTimeout> | undefined

function toAuthorization(token: RealtimeToken) {
  return { host: token.httpDomain, Authorization: token.token }
}

function encodeAuthProtocol(token: RealtimeToken): string {
  const base64Url = btoa(JSON.stringify(toAuthorization(token)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return AUTH_PROTOCOL_PREFIX + base64Url
}

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRealtimeEvent(value: unknown): value is RealtimeEvent {
  return isRecord(value) && typeof value.type === 'string'
}

function decodeEvents(encoded: unknown): RealtimeEvent[] {
  const items = Array.isArray(encoded) ? encoded : [encoded]
  return items.map(parseJson).filter(isRealtimeEvent)
}

function tokenRefreshDelay(expiresAt: string): number {
  const delay = Date.parse(expiresAt) - Date.now() - TOKEN_REFRESH_MARGIN_MS
  return delay > MIN_TOKEN_REFRESH_DELAY_MS ? delay : MIN_TOKEN_REFRESH_DELAY_MS
}

function reconnectDelay(attempt: number): number {
  const ceiling = Math.min(
    RECONNECT_BASE_DELAY_MS * 2 ** attempt,
    RECONNECT_MAX_DELAY_MS,
  )
  return ceiling / 2 + (Math.random() * ceiling) / 2
}

export function createRealtimeClient(deps: RealtimeClientDeps): RealtimeClient {
  const subscriptions = new Map<string, Subscription>()
  let token: RealtimeToken | null = null
  let socket: RealtimeSocket | null = null
  let isReady = false
  let isClosed = false
  let connectionTimeoutMs = DEFAULT_CONNECTION_TIMEOUT_MS
  let reconnectAttempt = 0
  let operationCount = 0
  let reconnectTimer: Timer
  let refreshTimer: Timer
  let keepAliveTimer: Timer

  const nextOperationId = (): string => String(++operationCount)

  const send = (message: object): void => {
    socket?.send(JSON.stringify(message))
  }

  const sendSubscribe = (id: string, channel: string): void => {
    if (!token) return
    send({
      type: 'subscribe',
      id,
      channel,
      authorization: toAuthorization(token),
    })
  }

  const dropSocket = (): void => {
    const dropped = socket
    socket = null
    isReady = false
    clearTimeout(keepAliveTimer)
    dropped?.close()
  }

  const close = (): void => {
    isClosed = true
    clearTimeout(reconnectTimer)
    clearTimeout(refreshTimer)
    dropSocket()
  }

  const scheduleConnect = (delayMs: number): void => {
    dropSocket()
    if (isClosed) return
    clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(() => void connect(), delayMs)
  }

  const reconnect = (): void => {
    scheduleConnect(reconnectDelay(reconnectAttempt))
    reconnectAttempt += 1
  }

  const watchKeepAlive = (): void => {
    clearTimeout(keepAliveTimer)
    keepAliveTimer = setTimeout(reconnect, connectionTimeoutMs)
  }

  const refreshToken = async (): Promise<void> => {
    const fresh = await deps.fetchToken().catch(() => null)
    if (isClosed) return
    if (fresh) return applyToken(fresh)
    refreshTimer = setTimeout(
      () => void refreshToken(),
      MIN_TOKEN_REFRESH_DELAY_MS,
    )
  }

  const applyToken = (fresh: RealtimeToken): void => {
    token = fresh
    clearTimeout(refreshTimer)
    refreshTimer = setTimeout(
      () => void refreshToken(),
      tokenRefreshDelay(fresh.expiresAt),
    )
  }

  const messageHandlers: Record<
    string,
    (message: Record<string, unknown>) => void
  > = {
    connection_ack: (message) => {
      isReady = true
      if (typeof message.connectionTimeoutMs === 'number')
        connectionTimeoutMs = message.connectionTimeoutMs
      watchKeepAlive()
      for (const [id, { channel }] of subscriptions) sendSubscribe(id, channel)
    },
    ka: () => {
      reconnectAttempt = 0
      watchKeepAlive()
    },
    subscribe_success: (message) => {
      subscriptions.get(String(message.id))?.onSubscribed?.()
    },
    subscribe_error: (message) => {
      console.warn(
        '[realtime] subscribe failed',
        subscriptions.get(String(message.id))?.channel,
        message.errors,
      )
    },
    data: (message) => {
      const subscription = subscriptions.get(String(message.id))
      if (!subscription) return
      for (const event of decodeEvents(message.event))
        subscription.onEvent(event)
    },
  }

  const handleMessage = (data: unknown): void => {
    const message = parseJson(data)
    if (!isRecord(message) || typeof message.type !== 'string') return
    if (!Object.hasOwn(messageHandlers, message.type)) return
    messageHandlers[message.type](message)
  }

  const openSocket = (current: RealtimeToken): void => {
    const opened = new deps.WebSocketImpl(
      `wss://${current.realtimeDomain}${REALTIME_PATH}`,
      [WEBSOCKET_PROTOCOL, encodeAuthProtocol(current)],
    )
    socket = opened
    opened.addEventListener('open', () => {
      if (socket === opened) send({ type: 'connection_init' })
    })
    opened.addEventListener('message', (message) => {
      if (socket === opened) handleMessage(message.data)
    })
    opened.addEventListener('close', () => {
      if (socket === opened) reconnect()
    })
  }

  const connect = async (): Promise<void> => {
    try {
      const fresh = await deps.fetchToken()
      if (isClosed) return
      if (!fresh) return scheduleConnect(UNAVAILABLE_RETRY_DELAY_MS)
      applyToken(fresh)
      openSocket(fresh)
    } catch {
      reconnect()
    }
  }

  const subscribe: RealtimeClient['subscribe'] = (
    channel,
    onEvent,
    onSubscribed,
  ) => {
    const id = nextOperationId()
    subscriptions.set(id, { channel, onEvent, onSubscribed })
    if (isReady) sendSubscribe(id, channel)
    return () => {
      if (subscriptions.delete(id) && isReady) send({ type: 'unsubscribe', id })
    }
  }

  const publish: RealtimeClient['publish'] = (channel, event) => {
    if (!isReady || !token) return
    send({
      type: 'publish',
      id: nextOperationId(),
      channel,
      events: [JSON.stringify(event)],
      authorization: toAuthorization(token),
    })
  }

  return { connect, subscribe, publish, close }
}
