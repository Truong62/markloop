import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthType, ConditionGuard } from '../constants/auth.constants';
import { AUTH_KEY, type AuthTypeDecoratorPayload } from '../decorators/auth.decorator';
import { AccessTokenGuard } from './accessToken.guard';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  private readonly authTypeGuardMap: Record<AuthType, CanActivate>;

  constructor(
    private readonly reflector: Reflector,
    accessTokenGuard: AccessTokenGuard,
  ) {
    this.authTypeGuardMap = {
      [AuthType.Bearer]: accessTokenGuard,
      [AuthType.None]: { canActivate: () => true },
    };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const authMetadata = this.reflector.getAllAndOverride<AuthTypeDecoratorPayload | undefined>(AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? {
      authTypes: [AuthType.Bearer],
      options: { condition: ConditionGuard.And },
    };

    const guards = authMetadata.authTypes.map((authType) => this.authTypeGuardMap[authType]);

    if (authMetadata.options.condition === ConditionGuard.Or) {
      for (const guard of guards) {
        const isAllowed = await Promise.resolve(guard.canActivate(context)).catch(() => false);
        if (isAllowed) return true;
      }
      return false;
    }

    for (const guard of guards) await guard.canActivate(context);
    return true;
  }
}
