import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AI_KEY_CONTEXT } from './aiKey.guard';
import type { ApiKeyContext } from './apikey.service';

export const AiKey = createParamDecorator((_data: unknown, ctx: ExecutionContext): ApiKeyContext => {
  const request = ctx.switchToHttp().getRequest<{ [AI_KEY_CONTEXT]?: ApiKeyContext }>();
  return request[AI_KEY_CONTEXT] as ApiKeyContext;
});
