import type { CookieOptions, Request, Response } from 'express';
import ms, { type StringValue } from 'ms';
import envConfig from './config';

export const REFRESH_COOKIE_NAME = 'refreshToken';

const baseOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: envConfig.COOKIE_SECURE,
  sameSite: envConfig.COOKIE_SAMESITE,
  path: '/auth',
  ...(envConfig.COOKIE_DOMAIN ? { domain: envConfig.COOKIE_DOMAIN } : {}),
});

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...baseOptions(),
    maxAge: ms(envConfig.REFRESH_TOKEN_EXPIRES_IN as StringValue),
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseOptions());
}

export function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string> | undefined;
  return cookies?.[REFRESH_COOKIE_NAME];
}

export const OAUTH_STATE_COOKIE_NAME = 'oauthState';

export function setOauthStateCookie(res: Response, nonce: string): void {
  res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
    httpOnly: true,
    secure: envConfig.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/auth',
    maxAge: ms('10m'),
  });
}

export function readOauthStateCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string> | undefined;
  return cookies?.[OAUTH_STATE_COOKIE_NAME];
}

export function clearOauthStateCookie(res: Response): void {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: envConfig.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/auth',
  });
}
