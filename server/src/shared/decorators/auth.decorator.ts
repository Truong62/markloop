import { SetMetadata } from '@nestjs/common';
import { AuthType, ConditionGuard } from '../constants/auth.constants';

export const AUTH_KEY = 'auth';

export interface AuthTypeDecoratorPayload {
  authTypes: AuthType[];
  options: { condition: ConditionGuard };
}

export const Auth = (
  authTypes: AuthType[],
  options: { condition: ConditionGuard } = { condition: ConditionGuard.And },
) => SetMetadata(AUTH_KEY, { authTypes, options });

export const isPublish = () => Auth([AuthType.None], { condition: ConditionGuard.Or });
