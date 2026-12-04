/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return */
jest.mock('uuid', () => ({ v4: () => 'test-uuid' }));

import { UnauthorizedException } from '@nestjs/common';
import envConfig from 'src/shared/config';
import {
  AccountNotVerifiedException,
  InvalidCredentialsException,
  InvalidEmailException,
  InvalidRecoveryCodeException,
  InvalidTOTPCodeException,
} from './auth.error';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

const CLIENT_ORIGIN = 'http://localhost:5173';
const OLD_REFRESH_TOKEN = 'old-refresh';
const NEW_REFRESH_TOKEN = 'new-refresh';
const OTP_REQUIRED = { status: 'require_otp', otpToken: 'otp-token' };

const makeUser = (overrides: Record<string, unknown> = {}) => ({
  id: 'u1',
  email: 'user@example.com',
  name: 'User',
  password: 'hashed-password',
  passwordChangedAt: null,
  phoneNumber: null,
  avatar: 'avatars/u1.png',
  totpSecret: null,
  recoveryCodes: [],
  status: 'ACTIVE',
  onboarding: null,
  onboardingCompletedAt: null,
  roleId: 'r-client',
  role: { id: 'r-client', name: 'client' },
  ...overrides,
});

const expectUnauthorized = async (promise: Promise<unknown>, message: string) => {
  await expect(promise).rejects.toBeInstanceOf(UnauthorizedException);
  await expect(promise).rejects.toHaveProperty('message', message);
};

describe('AuthService', () => {
  const authRepository = {
    findUniqueUserIncludeRole: jest.fn(),
    findTrustedDevice: jest.fn(),
    findDeviceByFingerprint: jest.fn(),
    createDevice: jest.fn(),
    updateDevice: jest.fn(),
    updateUser: jest.fn(),
    createRefreshToken: jest.fn(),
    findRefreshTokenIncludeUserRole: jest.fn(),
    rotateRefreshTokenAtomic: jest.fn(),
    deleteRefreshToken: jest.fn(),
    deleteAllRefreshTokensOfUser: jest.fn(),
  };
  const tokenService = {
    signAccessToken: jest.fn(),
    signRefreshToken: jest.fn(),
    verifyRefreshToken: jest.fn(),
    hashRefreshToken: jest.fn(),
  };
  const hashingService = { comparePassword: jest.fn() };
  const sharedUserRepository = { findUnique: jest.fn(), findUniqueWithRole: jest.fn() };
  const twoFactorAuthService = { verifyTOTP: jest.fn(), hashRecoveryCode: jest.fn() };
  const otpService = { issue: jest.fn() };
  const activityService = { log: jest.fn() };

  const makeSessionService = () =>
    new SessionService(
      authRepository as any,
      tokenService as any,
      sharedUserRepository as any,
      activityService as any,
    );

  const makeService = () =>
    new AuthService(
      authRepository as any,
      {} as any,
      tokenService as any,
      hashingService as any,
      sharedUserRepository as any,
      twoFactorAuthService as any,
      otpService as any,
      activityService as any,
      makeSessionService(),
    );

  const loginBody = (overrides: Record<string, unknown> = {}) =>
    ({
      email: 'user@example.com',
      password: 'Secret#1',
      userAgent: 'jest',
      ip: '127.0.0.1',
      origin: CLIENT_ORIGIN,
      ...overrides,
    }) as any;

  beforeEach(() => {
    jest.resetAllMocks();
    hashingService.comparePassword.mockResolvedValue(true);
    authRepository.createDevice.mockResolvedValue({ id: 'd-new' });
    authRepository.updateDevice.mockResolvedValue({ id: 'd-existing' });
    tokenService.signAccessToken.mockReturnValue('access-token');
    tokenService.signRefreshToken.mockReturnValue(NEW_REFRESH_TOKEN);
    tokenService.verifyRefreshToken.mockImplementation((token: string) =>
      Promise.resolve(
        token === OLD_REFRESH_TOKEN ? { userId: 'u1', iat: 1_000, exp: 2_000 } : { userId: 'u1', exp: 3_000 },
      ),
    );
    tokenService.hashRefreshToken.mockImplementation((token: string) => `hash(${token})`);
    otpService.issue.mockResolvedValue(OTP_REQUIRED);
  });

  describe('login', () => {
    it('rejects an email that does not match the request origin', async () => {
      await expect(makeService().login(loginBody({ origin: envConfig.ADMIN_ORIGIN }))).rejects.toBe(
        InvalidEmailException,
      );
      expect(authRepository.findUniqueUserIncludeRole).not.toHaveBeenCalled();
    });

    it('rejects an unknown user, a passwordless user and a wrong password alike', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValueOnce(null);
      await expect(makeService().login(loginBody())).rejects.toBe(InvalidCredentialsException);

      authRepository.findUniqueUserIncludeRole.mockResolvedValueOnce(makeUser({ password: null }));
      await expect(makeService().login(loginBody())).rejects.toBe(InvalidCredentialsException);

      authRepository.findUniqueUserIncludeRole.mockResolvedValueOnce(makeUser());
      hashingService.comparePassword.mockResolvedValueOnce(false);
      await expect(makeService().login(loginBody())).rejects.toBe(InvalidCredentialsException);
    });

    it('rejects a PENDING account', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser({ status: 'PENDING' }));
      await expect(makeService().login(loginBody())).rejects.toBe(AccountNotVerifiedException);
    });

    it('rejects a BLOCKED account', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser({ status: 'BLOCKED' }));
      await expectUnauthorized(makeService().login(loginBody()), 'Account is blocked');
    });

    it('asks for the second factor when 2FA is on and no code is sent', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser({ totpSecret: 'SECRET' }));
      await expect(makeService().login(loginBody())).resolves.toEqual({ status: 'require_totp' });
      expect(otpService.issue).not.toHaveBeenCalled();
      expect(authRepository.createDevice).not.toHaveBeenCalled();
    });

    it('opens a session on a valid TOTP code and rejects an invalid one', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser({ totpSecret: 'SECRET' }));
      twoFactorAuthService.verifyTOTP.mockReturnValueOnce(false);
      await expect(makeService().login(loginBody({ totpCode: '000000' }))).rejects.toBe(
        InvalidTOTPCodeException,
      );

      twoFactorAuthService.verifyTOTP.mockReturnValueOnce(true);
      const result = await makeService().login(loginBody({ totpCode: '123456' }));
      expect(twoFactorAuthService.verifyTOTP).toHaveBeenLastCalledWith({
        email: 'user@example.com',
        secret: 'SECRET',
        token: '123456',
      });
      expect(result).toMatchObject({ status: 'success', accessToken: 'access-token' });
      expect(otpService.issue).not.toHaveBeenCalled();
    });

    it('consumes a recovery code when 2FA is on', async () => {
      const user = makeUser({ totpSecret: 'SECRET', recoveryCodes: ['hash-a', 'hash-b'] });
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(user);
      twoFactorAuthService.hashRecoveryCode.mockReturnValueOnce('hash-missing');
      await expect(makeService().login(loginBody({ recoveryCode: 'nope' }))).rejects.toBe(
        InvalidRecoveryCodeException,
      );

      twoFactorAuthService.hashRecoveryCode.mockReturnValueOnce('hash-a');
      const result = await makeService().login(loginBody({ recoveryCode: 'code-a' }));
      expect(authRepository.updateUser).toHaveBeenCalledWith({ id: 'u1' }, { recoveryCodes: ['hash-b'] });
      expect(result).toMatchObject({ status: 'success' });
    });

    it('gives an admin a session directly, without email OTP or a trusted-device lookup', async () => {
      const admin = makeUser({
        email: `root@${envConfig.ADMIN_EMAIL_DOMAIN}`,
        roleId: 'r-admin',
        role: { id: 'r-admin', name: 'admin' },
      });
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(admin);
      const result = await makeService().login(
        loginBody({ email: admin.email, origin: envConfig.ADMIN_ORIGIN, fingerprint: 'fp' }),
      );
      expect(result).toMatchObject({ status: 'success' });
      expect(authRepository.findTrustedDevice).not.toHaveBeenCalled();
      expect(otpService.issue).not.toHaveBeenCalled();
    });

    it('skips the email OTP on a trusted device and reuses that device', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser());
      authRepository.findTrustedDevice.mockResolvedValue({ id: 'd-existing' });
      authRepository.findDeviceByFingerprint.mockResolvedValue({ id: 'd-existing' });

      const result = await makeService().login(loginBody({ fingerprint: 'fp' }));

      expect(authRepository.findTrustedDevice).toHaveBeenCalledWith('u1', 'fp');
      expect(authRepository.updateDevice).toHaveBeenCalledWith('d-existing', {
        userAgent: 'jest',
        ip: '127.0.0.1',
        isActive: true,
      });
      expect(authRepository.createDevice).not.toHaveBeenCalled();
      expect(otpService.issue).not.toHaveBeenCalled();
      expect(result).toMatchObject({ status: 'success' });
    });

    it('falls back to the email OTP for an unknown device', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(makeUser());
      authRepository.findTrustedDevice.mockResolvedValue(null);

      await expect(makeService().login(loginBody({ fingerprint: 'fp' }))).resolves.toBe(OTP_REQUIRED);
      await expect(makeService().login(loginBody())).resolves.toBe(OTP_REQUIRED);

      expect(otpService.issue).toHaveBeenCalledWith({ email: 'user@example.com', type: 'LOGIN' });
      expect(authRepository.createDevice).not.toHaveBeenCalled();
    });

    it('returns the session shape and stores only the refresh token hash', async () => {
      authRepository.findUniqueUserIncludeRole.mockResolvedValue(
        makeUser({ totpSecret: 'SECRET', recoveryCodes: ['hash-a'], passwordChangedAt: new Date(0) }),
      );
      twoFactorAuthService.verifyTOTP.mockReturnValue(true);

      const result = await makeService().login(loginBody({ totpCode: '123456' }));

      expect(result).toEqual({
        status: 'success',
        accessToken: 'access-token',
        refreshToken: NEW_REFRESH_TOKEN,
        user: {
          id: 'u1',
          email: 'user@example.com',
          name: 'User',
          phoneNumber: null,
          avatar: 'avatars/u1.png',
          status: 'ACTIVE',
          onboarding: null,
          onboardingCompletedAt: null,
          roleId: 'r-client',
          roleName: 'client',
        },
      });
      expect(authRepository.createDevice).toHaveBeenCalledWith({
        userId: 'u1',
        userAgent: 'jest',
        ip: '127.0.0.1',
        fingerprint: undefined,
        isTrusted: false,
        trustedAt: undefined,
      });
      expect(tokenService.signAccessToken).toHaveBeenCalledWith({
        userId: 'u1',
        deviceId: 'd-new',
        roleId: 'r-client',
        roleName: 'client',
      });
      expect(authRepository.createRefreshToken).toHaveBeenCalledWith({
        tokenHash: `hash(${NEW_REFRESH_TOKEN})`,
        deviceId: 'd-new',
        userId: 'u1',
        expiresAt: new Date(3_000_000),
      });
      expect(activityService.log).toHaveBeenCalledWith('u1', 'auth.login', {
        ip: '127.0.0.1',
        userAgent: 'jest',
      });
    });
  });

  describe('refreshTokens', () => {
    const storedToken = (userOverrides: Record<string, unknown> = {}) => ({
      token: `hash(${OLD_REFRESH_TOKEN})`,
      deviceId: 'd1',
      user: makeUser(userOverrides),
    });

    it('rotates the token and returns a new pair', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(
        storedToken({ recoveryCodes: ['hash-a'], passwordChangedAt: new Date(0) }),
      );
      authRepository.rotateRefreshTokenAtomic.mockResolvedValue({ token: `hash(${NEW_REFRESH_TOKEN})` });

      const result = await makeSessionService().refreshTokens(OLD_REFRESH_TOKEN);

      expect(authRepository.rotateRefreshTokenAtomic).toHaveBeenCalledWith({
        oldTokenHash: `hash(${OLD_REFRESH_TOKEN})`,
        newTokenHash: `hash(${NEW_REFRESH_TOKEN})`,
        userId: 'u1',
        deviceId: 'd1',
        expiresAt: new Date(3_000_000),
      });
      expect(tokenService.signAccessToken).toHaveBeenCalledWith({
        userId: 'u1',
        deviceId: 'd1',
        roleId: 'r-client',
        roleName: 'client',
      });
      expect(authRepository.updateDevice).toHaveBeenCalledWith('d1', { isActive: true });
      expect(authRepository.deleteAllRefreshTokensOfUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: NEW_REFRESH_TOKEN,
        user: {
          id: 'u1',
          email: 'user@example.com',
          name: 'User',
          phoneNumber: null,
          avatar: expect.stringMatching(/^https?:\/\/.+\/avatars\/u1\.png$/),
          status: 'ACTIVE',
          onboarding: null,
          onboardingCompletedAt: null,
          roleId: 'r-client',
          roleName: 'client',
        },
      });
    });

    it('revokes the whole family when the rotation finds the token already used', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(storedToken());
      authRepository.rotateRefreshTokenAtomic.mockResolvedValue(null);

      await expectUnauthorized(
        makeSessionService().refreshTokens(OLD_REFRESH_TOKEN),
        'Refresh token reuse detected',
      );
      expect(authRepository.deleteAllRefreshTokensOfUser).toHaveBeenCalledWith('u1');
      expect(tokenService.signAccessToken).not.toHaveBeenCalled();
    });

    it('revokes the family and refuses a BLOCKED user before rotating', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(storedToken({ status: 'BLOCKED' }));

      await expectUnauthorized(makeSessionService().refreshTokens(OLD_REFRESH_TOKEN), 'Account is blocked');
      expect(authRepository.deleteAllRefreshTokensOfUser).toHaveBeenCalledWith('u1');
      expect(authRepository.rotateRefreshTokenAtomic).not.toHaveBeenCalled();
    });

    it('revokes the family when a valid token is missing from the store', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(null);
      sharedUserRepository.findUnique.mockResolvedValue(makeUser());

      await expectUnauthorized(
        makeSessionService().refreshTokens(OLD_REFRESH_TOKEN),
        'Refresh token not found',
      );
      expect(sharedUserRepository.findUnique).toHaveBeenCalledWith({ id: 'u1' });
      expect(authRepository.deleteAllRefreshTokensOfUser).toHaveBeenCalledWith('u1');
    });

    it('keeps the family when the missing token predates a password change', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(null);
      sharedUserRepository.findUnique.mockResolvedValue(makeUser({ passwordChangedAt: new Date(1_000_001) }));

      await expectUnauthorized(
        makeSessionService().refreshTokens(OLD_REFRESH_TOKEN),
        'Refresh token not found',
      );
      expect(authRepository.deleteAllRefreshTokensOfUser).not.toHaveBeenCalled();
    });

    it('wraps any other failure as 401 carrying the original message', async () => {
      tokenService.verifyRefreshToken.mockRejectedValueOnce(new Error('jwt expired'));
      await expectUnauthorized(makeSessionService().refreshTokens(OLD_REFRESH_TOKEN), 'jwt expired');

      authRepository.findRefreshTokenIncludeUserRole.mockRejectedValueOnce('not-an-error');
      await expectUnauthorized(
        makeSessionService().refreshTokens(OLD_REFRESH_TOKEN),
        'Invalid refresh token',
      );
    });
  });

  describe('user responses', () => {
    const SECRET_FIELDS = ['password', 'totpSecret', 'passwordChangedAt', 'recoveryCodes'];
    const userWithSecrets = () =>
      makeUser({ totpSecret: 'SECRET', recoveryCodes: ['hash-a'], passwordChangedAt: new Date(0) });

    it('updateProfile returns the updated row without secret fields', async () => {
      const { role, ...row } = userWithSecrets();
      authRepository.updateUser.mockResolvedValue(row);

      const result = await makeService().updateProfile('u1', { name: 'New name' });

      expect(authRepository.updateUser).toHaveBeenCalledWith(
        { id: 'u1' },
        { name: 'New name', avatar: undefined },
      );
      expect(Object.keys(result)).toEqual(Object.keys(row).filter((key) => !SECRET_FIELDS.includes(key)));
      expect(role.name).toBe('client');
    });

    it('getMe reports the secret flags without returning the secrets', async () => {
      sharedUserRepository.findUniqueWithRole.mockResolvedValue(userWithSecrets());

      const result = await makeService().getMe('u1');

      expect(result).toMatchObject({ hasPassword: true, twoFactorEnabled: true, roleName: 'client' });
      for (const field of [...SECRET_FIELDS, 'role']) expect(result).not.toHaveProperty(field);
    });
  });

  describe('logout', () => {
    it('deletes the token and deactivates its device', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue({ deviceId: 'd1' });

      await expect(makeSessionService().logout(OLD_REFRESH_TOKEN)).resolves.toEqual({
        message: 'Logout successful',
      });
      expect(authRepository.deleteRefreshToken).toHaveBeenCalledWith(`hash(${OLD_REFRESH_TOKEN})`);
      expect(authRepository.updateDevice).toHaveBeenCalledWith('d1', { isActive: false });
    });

    it('answers 401 when the token is unknown', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue(null);
      await expectUnauthorized(makeSessionService().logout(OLD_REFRESH_TOKEN), 'Refresh token not found');
    });

    it('wraps any other failure as 401 carrying the original message', async () => {
      authRepository.findRefreshTokenIncludeUserRole.mockResolvedValue({ deviceId: 'd1' });
      authRepository.deleteRefreshToken.mockRejectedValueOnce(new Error('boom'));
      await expectUnauthorized(makeSessionService().logout(OLD_REFRESH_TOKEN), 'boom');

      tokenService.verifyRefreshToken.mockRejectedValueOnce('not-an-error');
      await expectUnauthorized(makeSessionService().logout(OLD_REFRESH_TOKEN), 'Invalid refresh token');
    });
  });
});
