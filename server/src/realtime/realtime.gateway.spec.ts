import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { NotificationWithRefs } from 'src/notification/notification.repo';
import type { PinCommentWithAuthor, PinWithComments } from 'src/pin/pin.repo';
import envConfig from 'src/shared/config';
import { RealtimeGateway } from './realtime.gateway';

const TOKEN_SECRET = 'realtime-test-secret';
const HTTP_DOMAIN = 'example.appsync-api.ap-southeast-1.amazonaws.com';
const REALTIME_DOMAIN = 'example.appsync-realtime-api.ap-southeast-1.amazonaws.com';
const PROJECT_ID = 'p1';
const PROJECT_CHANNEL = `/markloop/project/${PROJECT_ID}`;
const MAX_EVENT_BYTES = 240_000;
const START_MS = 1_700_000_000_000;
const MINUTE_MS = 60 * 1000;
const HOUR_SECONDS = 60 * 60;

const ORIGINAL_REALTIME_ENV = {
  REALTIME_TOKEN_SECRET: envConfig.REALTIME_TOKEN_SECRET,
  APPSYNC_HTTP_DOMAIN: envConfig.APPSYNC_HTTP_DOMAIN,
  APPSYNC_REALTIME_DOMAIN: envConfig.APPSYNC_REALTIME_DOMAIN,
};
const CONFIGURED_REALTIME_ENV = {
  REALTIME_TOKEN_SECRET: TOKEN_SECRET,
  APPSYNC_HTTP_DOMAIN: HTTP_DOMAIN,
  APPSYNC_REALTIME_DOMAIN: REALTIME_DOMAIN,
};

const PIN = { id: 'pin-1', projectId: PROJECT_ID, text: 'Fix the header' } as unknown as PinWithComments;
const COMMENT = { id: 'comment-1', pinId: 'pin-1', text: 'Done' } as unknown as PinCommentWithAuthor;

const ACCEPTED_RESPONSE = JSON.stringify({ failed: [], successful: [{ identifier: 'event-1', index: 0 }] });
const REJECTED_RESPONSE = JSON.stringify({ failed: [{ index: 0, code: 'Unauthorized' }], successful: [] });

const pinWithText = (text: string) => ({ ...PIN, text }) as unknown as PinWithComments;
const emptyPinEventBytes = Buffer.byteLength(
  JSON.stringify({ type: 'pin:status', payload: pinWithText('') }),
);

interface PublishedRequest {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  channel: string;
  events: string[];
}

interface ServerTokenClaims {
  role: string;
  iat: number;
  exp: number;
}

describe('RealtimeGateway', () => {
  const jwtService = new JwtService();
  let gateway: RealtimeGateway;
  let fetchSpy: jest.SpiedFunction<typeof fetch>;
  let errorLogSpy: jest.SpiedFunction<Logger['error']>;

  const publishedRequests = (): PublishedRequest[] =>
    fetchSpy.mock.calls.map(([url, init]) => {
      const body = JSON.parse(init?.body as string) as { channel: string; events: string[] };
      return {
        url: url as string,
        method: init?.method,
        headers: init?.headers as Record<string, string>,
        channel: body.channel,
        events: body.events,
      };
    });
  const publishedEnvelopes = (): unknown[] =>
    publishedRequests().flatMap((request) => request.events.map((event) => JSON.parse(event) as unknown));

  beforeEach(() => {
    Object.assign(envConfig, CONFIGURED_REALTIME_ENV);
    fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response(ACCEPTED_RESPONSE, { status: 200 })));
    errorLogSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    gateway = new RealtimeGateway(jwtService);
  });

  afterEach(() => {
    Object.assign(envConfig, ORIGINAL_REALTIME_ENV);
    jest.restoreAllMocks();
  });

  it.each([
    ['pin:created', (target: RealtimeGateway) => target.emitPinCreated(PROJECT_ID, PIN), PIN],
    ['pin:status', (target: RealtimeGateway) => target.emitPinStatus(PROJECT_ID, PIN), PIN],
    [
      'pin:deleted',
      (target: RealtimeGateway) => target.emitPinDeleted(PROJECT_ID, PIN.id),
      { pinId: PIN.id },
    ],
    ['comment:created', (target: RealtimeGateway) => target.emitCommentCreated(PROJECT_ID, COMMENT), COMMENT],
    [
      'agent:seen',
      (target: RealtimeGateway) => target.emitAgentSeen(PROJECT_ID),
      { at: expect.any(String) as string },
    ],
    [
      'prototype:updated',
      (target: RealtimeGateway) => target.emitPrototypeUpdated(PROJECT_ID),
      { at: expect.any(String) as string },
    ],
  ])('publishes %s to the project channel as one JSON string event', async (type, emit, payload) => {
    await emit(gateway);

    const [request, ...otherRequests] = publishedRequests();
    expect(otherRequests).toEqual([]);
    expect(request).toMatchObject({
      url: `https://${HTTP_DOMAIN}/event`,
      method: 'POST',
      channel: PROJECT_CHANNEL,
    });
    expect(request.headers['content-type']).toBe('application/json');
    expect(request.events).toEqual([expect.any(String)]);
    expect(publishedEnvelopes()).toEqual([{ type, payload }]);
  });

  it('authorizes the publish with a server token signed by the realtime secret', async () => {
    await gateway.emitPinDeleted(PROJECT_ID, PIN.id);

    const claims = jwtService.verify<ServerTokenClaims>(publishedRequests()[0].headers.Authorization, {
      secret: TOKEN_SECRET,
      algorithms: ['HS256'],
    });
    expect(claims).toEqual({
      role: 'server',
      iat: expect.any(Number) as number,
      exp: claims.iat + HOUR_SECONDS,
    });
  });

  it('publishes each notification to the channel of its recipient', async () => {
    const notifications = [
      { id: 'n1', userId: 'u1' },
      { id: 'n2', userId: 'u2' },
    ] as unknown as NotificationWithRefs[];

    await gateway.emitNotificationCreated(notifications);

    expect(publishedRequests().map((request) => request.channel)).toEqual([
      '/markloop/user/u1',
      '/markloop/user/u2',
    ]);
    expect(publishedEnvelopes()).toEqual([
      { type: 'notification:created', payload: notifications[0] },
      { type: 'notification:created', payload: notifications[1] },
    ]);
  });

  it('sends an event of exactly 240 KB in full', async () => {
    const pin = pinWithText('x'.repeat(MAX_EVENT_BYTES - emptyPinEventBytes));

    await gateway.emitPinStatus(PROJECT_ID, pin);

    expect(Buffer.byteLength(publishedRequests()[0].events[0])).toBe(MAX_EVENT_BYTES);
    expect(publishedEnvelopes()).toEqual([{ type: 'pin:status', payload: pin }]);
  });

  it.each([
    ['one byte over 240 KB', 'x'.repeat(MAX_EVENT_BYTES - emptyPinEventBytes + 1)],
    ['multi-byte text under 240 000 characters but over 240 KB', 'ệ'.repeat(MAX_EVENT_BYTES / 2)],
  ])('replaces an event of %s with its id', async (_case, text) => {
    await gateway.emitPinStatus(PROJECT_ID, pinWithText(text));

    expect(publishedEnvelopes()).toEqual([{ type: 'pin:status', payload: { id: PIN.id }, truncated: true }]);
  });

  it.each(Object.keys(CONFIGURED_REALTIME_ENV))('publishes nothing when %s is missing', async (key) => {
    Object.assign(envConfig, { [key]: undefined });

    await gateway.emitPinStatus(PROJECT_ID, PIN);
    await gateway.emitNotificationCreated([{ id: 'n1', userId: 'u1' }] as unknown as NotificationWithRefs[]);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(errorLogSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['the request fails', () => Promise.reject(new Error('network down'))],
    ['AppSync rejects the request', () => Promise.resolve(new Response('Unauthorized', { status: 401 }))],
    ['AppSync rejects the event', () => Promise.resolve(new Response(REJECTED_RESPONSE, { status: 200 }))],
  ])('logs and does not throw when %s', async (_case, respond) => {
    fetchSpy.mockImplementation(respond);

    await expect(gateway.emitPinStatus(PROJECT_ID, PIN)).resolves.toBeUndefined();

    expect(errorLogSpy).toHaveBeenCalledWith(
      `Failed to publish pin:status to ${PROJECT_CHANNEL}`,
      expect.any(Error),
    );
  });

  it('reuses the server token and re-signs it shortly before it expires', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(START_MS);
    await gateway.emitPinDeleted(PROJECT_ID, PIN.id);
    nowSpy.mockReturnValue(START_MS + 58 * MINUTE_MS);
    await gateway.emitPinDeleted(PROJECT_ID, PIN.id);
    nowSpy.mockReturnValue(START_MS + 59 * MINUTE_MS + 1000);
    await gateway.emitPinDeleted(PROJECT_ID, PIN.id);

    const [firstToken, reusedToken, renewedToken] = publishedRequests().map(
      (request) => request.headers.Authorization,
    );
    expect(reusedToken).toBe(firstToken);
    expect(renewedToken).not.toBe(firstToken);
    expect(jwtService.decode<ServerTokenClaims>(renewedToken).exp).toBe(
      (START_MS + 59 * MINUTE_MS + 1000) / 1000 + HOUR_SECONDS,
    );
  });
});
