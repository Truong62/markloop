import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from '../constants/auth.constants';
import { TokenService } from '../service/token.service';
import type { AccessTokenPayload } from '../types/auth';

export function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  return typeof authHeader === 'string' ? authHeader.split(' ')[1] : undefined;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly tokenService: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { [REQUEST_USER_KEY]?: AccessTokenPayload }>();
    const accessToken = extractBearerToken(req);
    if (!accessToken) throw new UnauthorizedException();

    // Verifies the JWT and re-checks the DB for block / password-change / role-change revocation.
    try {
      req[REQUEST_USER_KEY] = await this.tokenService.validateAccessToken(accessToken);
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}
