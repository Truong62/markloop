import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';
import {
  authorize,
  RESULT_CACHE_TTL_SECONDS,
  type AuthorizerEvent,
  type Operation,
} from '../realtime-authorizer';

const SECRET = 'realtime-test-secret';
const OTHER_SECRET = 'another-secret';
const NOW = 1_800_000_000;
const ONE_HOUR = 3600;
const PROJECT_CHANNEL = '/markloop/project/p1';
const PEERS_CHANNEL = '/markloop/peers/p1';
const USER_CHANNEL = '/markloop/user/u1';
const FOREIGN_CHANNEL = '/markloop/project/p2';
const HS256_HEADER = { alg: 'HS256', typ: 'JWT' };

const encode = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');

const hmac = (content: string, secret: string): string =>
  createHmac('sha256', secret).update(content).digest('base64url');

const sign = (payload: object, header: object = HS256_HEADER, secret: string = SECRET): string => {
  const signedPart = `${encode(header)}.${encode(payload)}`;
  return `${signedPart}.${hmac(signedPart, secret)}`;
};

const browserClaims = {
  sub: 'u1',
  ch: [PROJECT_CHANNEL, PEERS_CHANNEL, USER_CHANNEL],
  pub: [PEERS_CHANNEL],
  iat: NOW - 10,
  exp: NOW + ONE_HOUR,
};

const browserToken = sign(browserClaims);
const serverToken = sign({ role: 'server', iat: NOW - 10, exp: NOW + 60 });

const eventFor = (
  operation: Operation,
  channel: string | null,
  authorizationToken: string,
): AuthorizerEvent => ({
  authorizationToken,
  requestContext: { operation, channel },
});

const isAllowed = (operation: Operation, channel: string | null, token: string): boolean =>
  authorize(eventFor(operation, channel, token), SECRET, NOW).isAuthorized;

describe('token verification', () => {
  test('accepts a valid token', () => {
    assert.equal(isAllowed('EVENT_CONNECT', null, browserToken), true);
  });

  test('rejects an expired token', () => {
    const expired = sign({ ...browserClaims, exp: NOW - 1 });
    assert.equal(isAllowed('EVENT_CONNECT', null, expired), false);
  });

  test('rejects a token that expires exactly now', () => {
    const expiring = sign({ ...browserClaims, exp: NOW });
    assert.equal(isAllowed('EVENT_CONNECT', null, expiring), false);
  });

  test('rejects a token without exp', () => {
    const { exp: _exp, ...withoutExp } = browserClaims;
    assert.equal(isAllowed('EVENT_CONNECT', null, sign(withoutExp)), false);
  });

  test('rejects a tampered payload', () => {
    const [header, , signature] = browserToken.split('.');
    const forgedPayload = encode({ ...browserClaims, ch: [FOREIGN_CHANNEL] });
    assert.equal(
      isAllowed('EVENT_SUBSCRIBE', FOREIGN_CHANNEL, `${header}.${forgedPayload}.${signature}`),
      false,
    );
  });

  test('rejects a tampered signature', () => {
    const [header, payload, signature] = browserToken.split('.');
    const flipped = signature.startsWith('A') ? `B${signature.slice(1)}` : `A${signature.slice(1)}`;
    assert.equal(isAllowed('EVENT_CONNECT', null, `${header}.${payload}.${flipped}`), false);
  });

  test('rejects a token signed with another secret', () => {
    assert.equal(isAllowed('EVENT_CONNECT', null, sign(browserClaims, HS256_HEADER, OTHER_SECRET)), false);
  });

  test('rejects a non-HS256 header even when the HMAC matches', () => {
    assert.equal(isAllowed('EVENT_CONNECT', null, sign(browserClaims, { alg: 'HS512', typ: 'JWT' })), false);
  });

  test('rejects an unsigned alg none token', () => {
    const unsigned = `${encode({ alg: 'none' })}.${encode(browserClaims)}.`;
    assert.equal(isAllowed('EVENT_CONNECT', null, unsigned), false);
  });

  test('rejects malformed tokens', () => {
    for (const token of ['', 'abc', 'a.b', 'a.b.c.d', `${browserToken}.extra`]) {
      assert.equal(isAllowed('EVENT_CONNECT', null, token), false);
    }
  });
});

describe('EVENT_CONNECT', () => {
  test('allows any valid token', () => {
    assert.equal(isAllowed('EVENT_CONNECT', null, browserToken), true);
    assert.equal(isAllowed('EVENT_CONNECT', null, serverToken), true);
  });
});

describe('EVENT_SUBSCRIBE', () => {
  test('allows a channel listed in ch', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', PROJECT_CHANNEL, browserToken), true);
    assert.equal(isAllowed('EVENT_SUBSCRIBE', USER_CHANNEL, browserToken), true);
  });

  test('denies a channel outside ch', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', FOREIGN_CHANNEL, browserToken), false);
  });

  test('denies a wildcard that is not listed', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', '/markloop/project/*', browserToken), false);
  });

  test('denies a missing channel', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', null, browserToken), false);
  });

  test('denies the server role because it has no ch', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', PROJECT_CHANNEL, serverToken), false);
  });
});

describe('EVENT_PUBLISH', () => {
  test('allows a channel listed in pub', () => {
    assert.equal(isAllowed('EVENT_PUBLISH', PEERS_CHANNEL, browserToken), true);
  });

  test('denies a channel that is only in ch', () => {
    assert.equal(isAllowed('EVENT_PUBLISH', PROJECT_CHANNEL, browserToken), false);
    assert.equal(isAllowed('EVENT_PUBLISH', USER_CHANNEL, browserToken), false);
  });

  test('allows the server role on every channel', () => {
    assert.equal(isAllowed('EVENT_PUBLISH', PROJECT_CHANNEL, serverToken), true);
    assert.equal(isAllowed('EVENT_PUBLISH', USER_CHANNEL, serverToken), true);
  });

  test('denies another role without pub', () => {
    const viewer = sign({ role: 'viewer', iat: NOW, exp: NOW + 60 });
    assert.equal(isAllowed('EVENT_PUBLISH', PEERS_CHANNEL, viewer), false);
  });
});

describe('channel normalisation', () => {
  test('matches a claim without the leading slash against a request with it', () => {
    const token = sign({ ...browserClaims, ch: ['markloop/project/p1'], pub: ['markloop/peers/p1'] });
    assert.equal(isAllowed('EVENT_SUBSCRIBE', PROJECT_CHANNEL, token), true);
    assert.equal(isAllowed('EVENT_PUBLISH', PEERS_CHANNEL, token), true);
  });

  test('matches a claim with the leading slash against a request without it', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', 'markloop/project/p1', browserToken), true);
    assert.equal(isAllowed('EVENT_PUBLISH', 'markloop/peers/p1', browserToken), true);
  });

  test('does not match a different channel that shares a prefix', () => {
    assert.equal(isAllowed('EVENT_SUBSCRIBE', '/markloop/project/p10', browserToken), false);
  });
});

describe('unknown operation', () => {
  test('is denied', () => {
    const event = eventFor('EVENT_CONNECT', null, browserToken);
    const unknown = { ...event, requestContext: { ...event.requestContext, operation: 'EVENT_DELETE' } };
    assert.equal(authorize(unknown as unknown as AuthorizerEvent, SECRET, NOW).isAuthorized, false);
  });
});

describe('result cache lifetime', () => {
  test('caps the cache at the configured lifetime for a long-lived token', () => {
    const result = authorize(eventFor('EVENT_CONNECT', null, browserToken), SECRET, NOW);
    assert.equal(result.ttlOverride, RESULT_CACHE_TTL_SECONDS);
  });

  test('never caches past the token expiry', () => {
    const result = authorize(eventFor('EVENT_PUBLISH', PROJECT_CHANNEL, serverToken), SECRET, NOW);
    assert.equal(result.ttlOverride, 60);
  });
});
