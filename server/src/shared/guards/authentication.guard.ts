import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthType, ConditionGuard } from '../constants/auth.constants';
import { AUTH_KEY, type AuthTypeDecoratorPayload } from '../decorators/auth.decorator';
import { AccessTokenGuard } from './accessToken.guard';
import { ApiKeyGuard } from './apiKey.guard';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokenGuard: AccessTokenGuard,
    private readonly apiKeyGuard: ApiKeyGuard,
  ) {}

  private get authTypeGuardMap(): Record<AuthType, CanActivate> {
    return {
      [AuthType.Bearer]: this.accessTokenGuard,
      [AuthType.ApiKey]: this.apiKeyGuard,
      [AuthType.None]: { canActivate: () => true },
    };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<AuthTypeDecoratorPayload | undefined>(AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? {
      authTypes: [AuthType.Bearer],
      options: { condition: ConditionGuard.And },
    };

    const guards = meta.authTypes.map((t) => this.authTypeGuardMap[t]);

    if (meta.options.condition === ConditionGuard.Or) {
      for (const guard of guards) {
        const ok = await Promise.resolve(guard.canActivate(context)).catch(() => false);
        if (ok) return true;
      }
      return false;
    }

    for (const guard of guards) await guard.canActivate(context);
    return true;
  }
}
