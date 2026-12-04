import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import {
  createRealtimeClient,
  type RealtimeClient,
  type RealtimeEvent,
  type RealtimeSocket,
  type RealtimeToken,
} from '../src/lib/realtime-client.ts'

const HOUR_MS = 3_600_000
const KEEP_ALIVE_MS = 60_000
const CONNECTION_TIMEOUT_MS = 300_000
const MAX_RECONNECT_DELAY_MS = 30_000
const UNAVAILABLE_RETRY_DELAY_MS = 300_000
const MINUTES_PAST_TOKEN_REFRESH = 56
const HTTP_DOMAIN = 'http.example.com'
const REALTIME_DOMAIN = 'realtime.example.com'
const PROJECT_CHANNEL = '/markloop/project/p1'
const PEERS_CHANNEL = '/markloop/peers/p1'
const TOKEN_PREFIX = 'token?>~~?>'
const AUTH_PROTOCOL_PREFIX = 'header-'

type Listener = (message: { data: unknown }) => void

class FakeSocket implements RealtimeSocket {
  static opened: FakeSocket[] = []
  readonly url: string
  readonly protocols: string[]
  readonly sent: Record<string, unknown>[] = []
  isClosed = false
  private readonly listeners = new Map<string, Listener[]>()

  constructor(url: string, protocols: string[]) {
    this.url = url
    this.protocols = protocols
    FakeSocket.opened.push(this)
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }

  close(): void {
    this.isClosed = true
  }

  emit(type: 'open' | 'close'): void {
    for (const listener of this.listeners.get(type) ?? [])
      listener({ data: undefined })
  }

  receive(message: object): void {
    for (const listener of this.listeners.get('message') ?? [])
      listener({ data: JSON.stringify(message) })
  }
}

let tokenCount = 0

const tokenValue = (count: number): string => `${TOKEN_PREFIX}${count}`

const authorizationFor = (count: number) => ({
  host: HTTP_DOMAIN,
  Authorization: tokenValue(count),
})

const fetchToken = async (): Promise<RealtimeToken> => {
  tokenCount += 1
  return {
    token: tokenValue(tokenCount),
    httpDomain: HTTP_DOMAIN,
    realtimeDomain: REALTIME_DOMAIN,
    expiresAt: new Date(Date.now() + HOUR_MS).toISOString(),
  }
}

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve))

const latestSocket = (): FakeSocket => {
  const socket = FakeSocket.opened.at(-1)
  assert.ok(socket, 'expected a socket to be opened')
  return socket
}

const acknowledge = (socket: FakeSocket): void => {
  socket.emit('open')
  socket.receive({
    type: 'connection_ack',
    connectionTimeoutMs: CONNECTION_TIMEOUT_MS,
  })
}

const connectClient = async (): Promise<RealtimeClient> => {
  const client = createRealtimeClient({ fetchToken, WebSocketImpl: FakeSocket })
  await client.connect()
  return client
}

const waitForReconnect = async (): Promise<void> => {
  mock.timers.tick(MAX_RECONNECT_DELAY_MS)
  await flushPromises()
}

const passKeepAliveMinutes = (socket: FakeSocket, minutes: number): void => {
  for (let minute = 0; minute < minutes; minute += 1) {
    socket.receive({ type: 'ka' })
    mock.timers.tick(KEEP_ALIVE_MS)
  }
}

beforeEach(() => {
  tokenCount = 0
  FakeSocket.opened = []
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
})

afterEach(() => {
  mock.timers.reset()
})

test('connects with the auth subprotocol and subscribes only after the ack', async () => {
  const client = await connectClient()
  client.subscribe(PROJECT_CHANNEL, () => {})
  const socket = latestSocket()
  const authorizationJson = JSON.stringify(authorizationFor(1))
  const base64 = Buffer.from(authorizationJson).toString('base64')

  for (const character of ['+', '/', '=']) assert.ok(base64.includes(character))
  assert.equal(socket.url, `wss://${REALTIME_DOMAIN}/event/realtime`)
  assert.deepEqual(socket.protocols, [
    'aws-appsync-event-ws',
    AUTH_PROTOCOL_PREFIX + Buffer.from(authorizationJson).toString('base64url'),
  ])
  assert.deepEqual(socket.sent, [])

  socket.emit('open')
  assert.deepEqual(socket.sent, [{ type: 'connection_init' }])

  socket.receive({
    type: 'connection_ack',
    connectionTimeoutMs: CONNECTION_TIMEOUT_MS,
  })
  assert.deepEqual(socket.sent.slice(1), [
    {
      type: 'subscribe',
      id: '1',
      channel: PROJECT_CHANNEL,
      authorization: authorizationFor(1),
    },
  ])
})

test('dispatches data events sent as a JSON string, an array of JSON strings or a parsed object', async () => {
  const client = await connectClient()
  const received: RealtimeEvent[] = []
  client.subscribe(PROJECT_CHANNEL, (event) => received.push(event))
  const socket = latestSocket()
  acknowledge(socket)
  const deleted = { type: 'pin:deleted', payload: { pinId: 'a' } }
  const seen = { type: 'agent:seen', payload: { at: 'now' } }

  socket.receive({ type: 'data', id: '1', event: JSON.stringify(deleted) })
  socket.receive({
    type: 'data',
    id: '1',
    event: [JSON.stringify(seen), 'not json', JSON.stringify(deleted)],
  })
  socket.receive({ type: 'data', id: '1', event: seen })
  socket.receive({ type: 'data', id: 'other', event: JSON.stringify(seen) })

  assert.deepEqual(received, [deleted, seen, deleted, seen])
})

test('reports a successful subscription and stops delivering after unsubscribe', async () => {
  const client = await connectClient()
  const received: RealtimeEvent[] = []
  const onSubscribed = mock.fn()
  const unsubscribe = client.subscribe(
    PROJECT_CHANNEL,
    (event) => received.push(event),
    onSubscribed,
  )
  const socket = latestSocket()
  acknowledge(socket)

  socket.receive({ type: 'subscribe_success', id: '1' })
  assert.equal(onSubscribed.mock.callCount(), 1)

  unsubscribe()
  socket.receive({
    type: 'data',
    id: '1',
    event: JSON.stringify({ type: 'agent:seen', payload: { at: 'now' } }),
  })

  assert.deepEqual(socket.sent.at(-1), { type: 'unsubscribe', id: '1' })
  assert.deepEqual(received, [])
})

test('publishes one JSON string event per message and drops events before the ack', async () => {
  const client = await connectClient()
  const socket = latestSocket()
  const event = { type: 'cursor:move', payload: { clientId: 'c1', x: 1, y: 2 } }

  socket.emit('open')
  client.publish(PEERS_CHANNEL, event)
  assert.deepEqual(socket.sent, [{ type: 'connection_init' }])

  acknowledge(socket)
  client.publish(PEERS_CHANNEL, event)
  assert.deepEqual(socket.sent.at(-1), {
    type: 'publish',
    id: '1',
    channel: PEERS_CHANNEL,
    events: [JSON.stringify(event)],
    authorization: authorizationFor(1),
  })
})

test('reconnects with a fresh token and resubscribes when the socket closes', async () => {
  const client = await connectClient()
  client.subscribe(PROJECT_CHANNEL, () => {})
  const first = latestSocket()
  acknowledge(first)

  first.emit('close')
  await waitForReconnect()
  const second = latestSocket()
  acknowledge(second)

  assert.notEqual(second, first)
  assert.equal(tokenCount, 2)
  assert.deepEqual(second.sent, [
    { type: 'connection_init' },
    {
      type: 'subscribe',
      id: '1',
      channel: PROJECT_CHANNEL,
      authorization: authorizationFor(2),
    },
  ])
})

test('reconnects when no keep-alive arrives within the connection timeout', async () => {
  await connectClient()
  const first = latestSocket()
  acknowledge(first)

  mock.timers.tick(CONNECTION_TIMEOUT_MS)
  assert.equal(first.isClosed, true)

  await waitForReconnect()
  assert.equal(FakeSocket.opened.length, 2)
})

test('refreshes the token before it expires without reconnecting', async () => {
  const client = await connectClient()
  const socket = latestSocket()
  acknowledge(socket)

  passKeepAliveMinutes(socket, MINUTES_PAST_TOKEN_REFRESH)
  await flushPromises()
  client.publish(PEERS_CHANNEL, { type: 'presence:ping', payload: {} })

  assert.equal(tokenCount, 2)
  assert.equal(FakeSocket.opened.length, 1)
  assert.equal(socket.isClosed, false)
  assert.deepEqual(socket.sent.at(-1)?.authorization, authorizationFor(2))
})

test('keeps the connection and retries when a token refresh is refused', async () => {
  let attempts = 0
  const client = createRealtimeClient({
    fetchToken: () => {
      attempts += 1
      return attempts === 2 ? Promise.resolve(null) : fetchToken()
    },
    WebSocketImpl: FakeSocket,
  })
  await client.connect()
  const socket = latestSocket()
  acknowledge(socket)

  passKeepAliveMinutes(socket, MINUTES_PAST_TOKEN_REFRESH)
  await flushPromises()
  assert.equal(attempts, 2)
  assert.equal(socket.isClosed, false)

  passKeepAliveMinutes(socket, 1)
  await flushPromises()
  client.publish(PEERS_CHANNEL, { type: 'presence:ping', payload: {} })

  assert.equal(attempts, 3)
  assert.equal(FakeSocket.opened.length, 1)
  assert.deepEqual(socket.sent.at(-1)?.authorization, authorizationFor(2))
})

test('retries only after a long delay while realtime is unavailable', async () => {
  const fetchNoToken = mock.fn(async () => null)
  const client = createRealtimeClient({
    fetchToken: fetchNoToken,
    WebSocketImpl: FakeSocket,
  })

  await client.connect()
  await waitForReconnect()
  assert.equal(fetchNoToken.mock.callCount(), 1)

  mock.timers.tick(UNAVAILABLE_RETRY_DELAY_MS)
  await flushPromises()
  assert.equal(fetchNoToken.mock.callCount(), 2)
  assert.equal(FakeSocket.opened.length, 0)
})

test('retries with backoff when the token request fails', async () => {
  let attempts = 0
  const client = createRealtimeClient({
    fetchToken: () => {
      attempts += 1
      return attempts === 1
        ? Promise.reject(new Error('offline'))
        : fetchToken()
    },
    WebSocketImpl: FakeSocket,
  })

  await client.connect()
  assert.equal(FakeSocket.opened.length, 0)

  await waitForReconnect()
  assert.equal(attempts, 2)
  assert.equal(FakeSocket.opened.length, 1)
})

test('stops refreshing the token after close', async () => {
  const client = await connectClient()
  const socket = latestSocket()
  acknowledge(socket)

  passKeepAliveMinutes(socket, MINUTES_PAST_TOKEN_REFRESH)
  client.close()
  await flushPromises()
  mock.timers.tick(HOUR_MS)
  await flushPromises()

  assert.equal(tokenCount, 2)
})

test('does not reconnect after close', async () => {
  const client = await connectClient()
  const socket = latestSocket()
  acknowledge(socket)

  client.close()
  socket.emit('close')
  await waitForReconnect()

  assert.equal(socket.isClosed, true)
  assert.equal(FakeSocket.opened.length, 1)
})

test('ignores a token request that settles after close', async () => {
  const settlers: Array<(token: RealtimeToken | Error) => void> = []
  const fetchPendingToken = mock.fn(
    () =>
      new Promise<RealtimeToken>((resolve, reject) => {
        settlers.push((result) =>
          result instanceof Error ? reject(result) : resolve(result),
        )
      }),
  )
  const connectThenClose = (): Promise<void> => {
    const client = createRealtimeClient({
      fetchToken: fetchPendingToken,
      WebSocketImpl: FakeSocket,
    })
    const connecting = client.connect()
    client.close()
    return connecting
  }

  const resolved = connectThenClose()
  const rejected = connectThenClose()
  settlers[0](await fetchToken())
  settlers[1](new Error('offline'))
  await Promise.all([resolved, rejected])
  await waitForReconnect()

  assert.equal(fetchPendingToken.mock.callCount(), 2)
  assert.equal(FakeSocket.opened.length, 0)
})
