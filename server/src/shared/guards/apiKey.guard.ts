import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import envConfig from '../config';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const xApiKey = req.headers['x-api-key'];
    if (xApiKey !== envConfig.API_KEY) throw new UnauthorizedException();
    return true;
  }
}
