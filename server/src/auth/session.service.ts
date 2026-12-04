import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Role, User } from 'generated/prisma/client';
import { UserStatus } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { TokenService } from 'src/shared/service/token.service';
import type { RefreshTokenPayload, TokenPayload } from 'src/shared/types/auth';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  AccountBlockedException,
  RefreshTokenNotFoundException,
  RefreshTokenReuseDetectedException,
} from './auth.error';
import { omitSecrets } from './auth.helper';
import type { UserSecretField } from './auth.model';
import { AuthRepository } from './auth.repo';

export type SessionResult = {
  status: 'success';
  accessToken: string;
  refreshToken: string;
  user: Omit<User, UserSecretField | 'role'> & { roleName: string };
};

type IssuedRefreshToken = { refreshToken: string; tokenHash: string; expiresAt: Date };

const INVALID_REFRESH_TOKEN_MESSAGE = 'Invalid refresh token';

const toUnauthorized = (error: unknown): UnauthorizedException =>
  error instanceof UnauthorizedException
    ? error
    : new UnauthorizedException(error instanceof Error ? error.message : INVALID_REFRESH_TOKEN_MESSAGE);

@Injectable()
export class SessionService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly tokenService: TokenService,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly activityService: ActivityService,
  ) {}

  async createSession(args: {
    user: User & { role: Role };
    userAgent: string;
    ip: string;
    fingerprint?: string;
    trustDevice?: boolean;
  }): Promise<SessionResult> {
    const trustDevice = Boolean(args.trustDevice && args.fingerprint);
    const existingDevice = args.fingerprint
      ? await this.authRepository.findDeviceByFingerprint(args.user.id, args.fingerprint)
      : null;

    const device = existingDevice
      ? await this.authRepository.updateDevice(existingDevice.id, {
          userAgent: args.userAgent,
          ip: args.ip,
          isActive: true,
          ...(trustDevice ? { isTrusted: true, trustedAt: new Date() } : {}),
        })
      : await this.authRepository.createDevice({
          userId: args.user.id,
          userAgent: args.userAgent,
          ip: args.ip,
          fingerprint: args.fingerprint,
          isTrusted: trustDevice,
          trustedAt: trustDevice ? new Date() : undefined,
        });

    const tokens = await this.generateTokens({
      userId: args.user.id,
      deviceId: device.id,
      roleId: args.user.roleId,
      roleName: args.user.role.name,
    });

    await this.activityService.log(args.user.id, 'auth.login', {
      ip: args.ip,
      userAgent: args.userAgent,
    });

    const { role, ...safeUser } = omitSecrets(args.user);
    return { status: 'success', ...tokens, user: { ...safeUser, roleName: role.name } };
  }

  async generateTokens(payload: TokenPayload): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = this.tokenService.signAccessToken(payload);
    const { refreshToken, tokenHash, expiresAt } = await this.issueRefreshToken(payload.userId);

    await this.authRepository.createRefreshToken({
      tokenHash,
      deviceId: payload.deviceId,
      userId: payload.userId,
      expiresAt,
    });

    return { accessToken, refreshToken };
  }

  private async issueRefreshToken(userId: string): Promise<IssuedRefreshToken> {
    const refreshToken = this.tokenService.signRefreshToken({ userId });
    const { exp } = await this.tokenService.verifyRefreshToken(refreshToken);
    return {
      refreshToken,
      tokenHash: this.tokenService.hashRefreshToken(refreshToken),
      expiresAt: new Date(exp * 1000),
    };
  }

  async refreshTokens(refreshToken: string) {
    try {
      const payload = await this.tokenService.verifyRefreshToken(refreshToken);
      const tokenHash = this.tokenService.hashRefreshToken(refreshToken);
      const storedToken = await this.authRepository.findRefreshTokenIncludeUserRole(tokenHash);
      if (!storedToken) {
        await this.revokeFamilyUnlessPasswordChanged(payload);
        throw RefreshTokenNotFoundException;
      }

      if (storedToken.user.status === UserStatus.BLOCKED) {
        await this.authRepository.deleteAllRefreshTokensOfUser(payload.userId);
        throw AccountBlockedException;
      }

      const newRefreshToken = await this.rotateRefreshToken({
        oldTokenHash: tokenHash,
        userId: payload.userId,
        deviceId: storedToken.deviceId,
      });

      const accessToken = this.tokenService.signAccessToken({
        userId: payload.userId,
        deviceId: storedToken.deviceId,
        roleId: storedToken.user.roleId,
        roleName: storedToken.user.role.name,
      });
      await this.authRepository.updateDevice(storedToken.deviceId, { isActive: true });

      const { role, ...safeUser } = omitSecrets(storedToken.user);
      return {
        accessToken,
        refreshToken: newRefreshToken,
        user: { ...safeUser, roleName: role.name, avatar: keyToPublicUrl(safeUser.avatar) },
      };
    } catch (error) {
      throw toUnauthorized(error);
    }
  }

  private async revokeFamilyUnlessPasswordChanged(payload: RefreshTokenPayload): Promise<void> {
    const user = await this.sharedUserRepository.findUnique({ id: payload.userId });
    const wasIssuedBeforePasswordChange =
      !!user?.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime();
    if (wasIssuedBeforePasswordChange) return;
    await this.authRepository.deleteAllRefreshTokensOfUser(payload.userId);
  }

  private async rotateRefreshToken(args: {
    oldTokenHash: string;
    userId: string;
    deviceId: string;
  }): Promise<string> {
    const { refreshToken, tokenHash, expiresAt } = await this.issueRefreshToken(args.userId);
    const rotatedToken = await this.authRepository.rotateRefreshTokenAtomic({
      oldTokenHash: args.oldTokenHash,
      newTokenHash: tokenHash,
      userId: args.userId,
      deviceId: args.deviceId,
      expiresAt,
    });
    if (!rotatedToken) {
      await this.authRepository.deleteAllRefreshTokensOfUser(args.userId);
      throw RefreshTokenReuseDetectedException;
    }
    return refreshToken;
  }

  async logout(refreshToken: string) {
    try {
      await this.tokenService.verifyRefreshToken(refreshToken);
      const tokenHash = this.tokenService.hashRefreshToken(refreshToken);
      const storedToken = await this.authRepository.findRefreshTokenIncludeUserRole(tokenHash);
      if (!storedToken) throw RefreshTokenNotFoundException;

      await Promise.all([
        this.authRepository.deleteRefreshToken(tokenHash),
        this.authRepository.updateDevice(storedToken.deviceId, { isActive: false }),
      ]);
      return { message: 'Logout successful' };
    } catch (error) {
      throw toUnauthorized(error);
    }
  }
}
