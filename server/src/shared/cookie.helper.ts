import type { CookieOptions, Request, Response } from 'express';
import ms from 'ms';
import envConfig from './config';

const REFRESH_COOKIE_NAME = 'refreshToken';
const OAUTH_STATE_COOKIE_NAME = 'oauthState';
const AUTH_COOKIE_PATH = '/auth';
const OAUTH_STATE_TTL = '10m';

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: envConfig.COOKIE_SECURE,
  sameSite: envConfig.COOKIE_SAMESITE,
  path: AUTH_COOKIE_PATH,
  ...(envConfig.COOKIE_DOMAIN ? { domain: envConfig.COOKIE_DOMAIN } : {}),
};

const oauthStateCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: envConfig.COOKIE_SECURE,
  sameSite: 'lax',
  path: AUTH_COOKIE_PATH,
};

function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, string> | undefined;
  return cookies?.[name];
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...refreshCookieOptions,
    maxAge: ms(envConfig.REFRESH_TOKEN_EXPIRES_IN),
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
}

export function readRefreshCookie(req: Request): string | undefined {
  return readCookie(req, REFRESH_COOKIE_NAME);
}

export function setOauthStateCookie(res: Response, nonce: string): void {
  res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
    ...oauthStateCookieOptions,
    maxAge: ms(OAUTH_STATE_TTL),
  });
}

export function readOauthStateCookie(req: Request): string | undefined {
  return readCookie(req, OAUTH_STATE_COOKIE_NAME);
}

export function clearOauthStateCookie(res: Response): void {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, oauthStateCookieOptions);
}
