import { applyDecorators, SetMetadata } from '@nestjs/common';
import { isPublish } from './auth.decorator';

export const OPTIONAL_AUTH_KEY = 'optionalAuth';
// Allow reading the access token via ?token= (query strings leak into logs/Referer → token-leak risk). OFF by default.
// Only enable for plain browser GET routes that can't attach a header — e.g. prototype iframe (Referrer-Policy: no-referrer is set).
export const OPTIONAL_AUTH_ALLOW_QUERY_TOKEN_KEY = 'optionalAuthAllowQueryToken';

export const OptionalAuth = (opts: { allowQueryToken?: boolean } = {}) =>
  applyDecorators(
    isPublish(),
    SetMetadata(OPTIONAL_AUTH_KEY, true),
    SetMetadata(OPTIONAL_AUTH_ALLOW_QUERY_TOKEN_KEY, opts.allowQueryToken ?? false),
  );
