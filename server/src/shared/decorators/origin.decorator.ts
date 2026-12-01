import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const Origin = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const origin = req.headers['origin'];
  if (origin) return origin;

  const referer = req.headers['referer'];
  if (!referer) return '';

  try {
    return new URL(referer).origin;
  } catch {
    return '';
  }
});
