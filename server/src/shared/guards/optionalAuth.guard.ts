import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../constants/auth.constants';
import { OPTIONAL_AUTH_ALLOW_QUERY_TOKEN_KEY, OPTIONAL_AUTH_KEY } from '../decorators/optionalAuth.decorator';
import { TokenService } from '../service/token.service';
import type { AccessTokenPayload } from '../types/auth';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isOptional = this.reflector.getAllAndOverride<boolean | undefined>(OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isOptional) return true;

    const req = context.switchToHttp().getRequest<Request & { [REQUEST_USER_KEY]?: AccessTokenPayload }>();
    const authHeader = req.headers.authorization;
    // Authorization header is primary. Query ?token= fallback is ONLY for opt-in routes (allowQueryToken) —
    // plain browser GETs can't attach a header (e.g. prototype iframe). Other routes do NOT accept ?token=
    // to avoid leaking the access token via access logs / Referer.
    const allowQueryToken = this.reflector.getAllAndOverride<boolean | undefined>(
      OPTIONAL_AUTH_ALLOW_QUERY_TOKEN_KEY,
      [context.getHandler(), context.getClass()],
    );
    const queryToken = allowQueryToken && typeof req.query?.token === 'string' ? req.query.token : undefined;
    const token = (typeof authHeader === 'string' ? authHeader.split(' ')[1] : undefined) ?? queryToken;
    if (token) {
      try {
        // Full stateful validation (block / password-change / role-change) so a revoked or stale token
        // can't keep read access to private content — must match AccessTokenGuard, not just verify the JWT.
        req[REQUEST_USER_KEY] = await this.tokenService.validateAccessToken(token);
      } catch {
        // invalid/revoked token → treat as guest, still allow through.
      }
    }
    return true;
  }
}
