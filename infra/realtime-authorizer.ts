import { createHmac, timingSafeEqual } from 'node:crypto';

export const RESULT_CACHE_TTL_SECONDS = 300;

const SUPPORTED_ALGORITHM = 'HS256';
const SERVER_ROLE = 'server';
const TOKEN_SEGMENT_COUNT = 3;
const MILLISECONDS_PER_SECOND = 1000;

export type Operation = 'EVENT_CONNECT' | 'EVENT_SUBSCRIBE' | 'EVENT_PUBLISH';

export interface AuthorizerEvent {
  readonly authorizationToken: string;
  readonly requestContext: {
    readonly operation: Operation;
    readonly channel: string | null;
  };
}

export interface AuthorizerResult {
  readonly isAuthorized: boolean;
  readonly ttlOverride?: number;
}

type Claims = Record<string, unknown>;

type ChannelRule = (claims: Claims, channel: string | null) => boolean;

const DENIED: AuthorizerResult = { isAuthorized: false };

const parseSegment = (segment: string): Claims | null => {
  try {
    const value: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Claims) : null;
  } catch {
    return null;
  }
};

const hasValidSignature = (signedPart: string, signature: string, secret: string): boolean => {
  const expected = createHmac('sha256', secret).update(signedPart).digest();
  const actual = Buffer.from(signature, 'base64url');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const verifyToken = (token: unknown, secret: string): { claims: Claims; expiresAt: number } | null => {
  if (typeof token !== 'string') return null;
  const segments = token.split('.');
  if (segments.length !== TOKEN_SEGMENT_COUNT) return null;
  const [header, payload, signature] = segments;
  if (!hasValidSignature(`${header}.${payload}`, signature, secret)) return null;
  if (parseSegment(header)?.alg !== SUPPORTED_ALGORITHM) return null;
  const claims = parseSegment(payload);
  if (!claims || typeof claims.exp !== 'number') return null;
  return { claims, expiresAt: claims.exp };
};

const normalizeChannel = (channel: string): string => channel.replace(/^\/+/, '');

const listsChannel = (allowed: unknown, channel: string | null): boolean =>
  channel !== null &&
  Array.isArray(allowed) &&
  allowed.some((item) => typeof item === 'string' && normalizeChannel(item) === normalizeChannel(channel));

const CHANNEL_RULES: Record<Operation, ChannelRule> = {
  EVENT_CONNECT: () => true,
  EVENT_SUBSCRIBE: (claims, channel) => listsChannel(claims.ch, channel),
  EVENT_PUBLISH: (claims, channel) => claims.role === SERVER_ROLE || listsChannel(claims.pub, channel),
};

export const authorize = (event: AuthorizerEvent, secret: string, nowSeconds: number): AuthorizerResult => {
  const verified = verifyToken(event.authorizationToken, secret);
  if (!verified || verified.expiresAt <= nowSeconds) return DENIED;
  const { operation, channel } = event.requestContext;
  const rule: ChannelRule | undefined = CHANNEL_RULES[operation];
  if (!rule?.(verified.claims, channel)) return DENIED;
  return {
    isAuthorized: true,
    ttlOverride: Math.min(RESULT_CACHE_TTL_SECONDS, Math.floor(verified.expiresAt - nowSeconds)),
  };
};

export const handler = async (event: AuthorizerEvent): Promise<AuthorizerResult> => {
  const secret = process.env.REALTIME_TOKEN_SECRET;
  if (!secret) throw new Error('realtime authorizer: REALTIME_TOKEN_SECRET is not set');
  return authorize(event, secret, Math.floor(Date.now() / MILLISECONDS_PER_SECOND));
};
