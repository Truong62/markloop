import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AdminActor as AdminActorType } from 'src/admin/audit.service';
import { REQUEST_USER_KEY } from '../constants/auth.constants';
import type { AccessTokenPayload } from '../types/auth';

// Bundles the acting admin's id with the request origin (ip + user-agent) for the audit trail.
export const AdminActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): AdminActorType => {
  const req = ctx.switchToHttp().getRequest<Request & { [REQUEST_USER_KEY]?: AccessTokenPayload }>();
  const user = req[REQUEST_USER_KEY];
  return {
    id: user?.userId ?? '',
    ip: req.ip,
    userAgent: req.headers['user-agent'] ?? undefined,
  };
});
