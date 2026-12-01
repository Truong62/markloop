import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUEST_USER_KEY } from '../constants/auth.constants';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const makeGuard = (requiredRoles: string[] | undefined) => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(requiredRoles);
    return new RolesGuard(reflector);
  };

  const contextWithUser = (user: unknown) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ [REQUEST_USER_KEY]: user }) }),
      getHandler: () => ({}),
      getClass: () => ({}),
    }) as unknown as ExecutionContext;

  it('allows routes without @Roles metadata', () => {
    expect(makeGuard(undefined).canActivate(contextWithUser(undefined))).toBe(true);
  });

  it('allows a user whose roleName matches', () => {
    expect(makeGuard(['admin']).canActivate(contextWithUser({ roleName: 'admin' }))).toBe(true);
  });

  it('blocks a user whose roleName does not match', () => {
    expect(() => makeGuard(['admin']).canActivate(contextWithUser({ roleName: 'client' }))).toThrow(
      ForbiddenException,
    );
  });

  it('blocks when there is no authenticated user', () => {
    expect(() => makeGuard(['admin']).canActivate(contextWithUser(undefined))).toThrow(ForbiddenException);
  });
});
