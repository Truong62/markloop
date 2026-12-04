import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { REQUEST_USER_KEY } from 'src/shared/constants/auth.constants';
import type { AccessTokenPayload } from 'src/shared/types/auth';

export type AdminActor = { id: string; ip?: string; userAgent?: string };

export const AdminActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): AdminActor => {
  const req = ctx.switchToHttp().getRequest<Request & { [REQUEST_USER_KEY]?: AccessTokenPayload }>();
  const user = req[REQUEST_USER_KEY];
  return {
    id: user?.userId ?? '',
    ip: req.ip,
    userAgent: req.headers['user-agent'] ?? undefined,
  };
});
