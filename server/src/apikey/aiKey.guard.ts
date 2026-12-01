import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiKeyService, type ApiKeyContext } from './apikey.service';

export const AI_KEY_CONTEXT = 'aiKeyContext';

@Injectable()
export class AiKeyGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { [AI_KEY_CONTEXT]?: ApiKeyContext }>();
    const raw = req.headers['x-api-key'];
    const ctx = await this.apiKeyService.verify(typeof raw === 'string' ? raw : '');
    req[AI_KEY_CONTEXT] = ctx;
    return true;
  }
}
