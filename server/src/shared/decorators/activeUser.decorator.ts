import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { REQUEST_USER_KEY } from '../constants/auth.constants';
import type { AccessTokenPayload } from '../types/auth';

export const ActiveUser = createParamDecorator(
  (field: keyof AccessTokenPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ [REQUEST_USER_KEY]?: AccessTokenPayload }>();
    const user = request[REQUEST_USER_KEY];
    if (!user) return undefined;
    return field ? user[field] : user;
  },
);
