import { Injectable } from '@nestjs/common';
import type {
  Device,
  Prisma,
  RefreshToken,
  Role,
  User,
  UserStatus,
  VerificationCode,
  VerificationCodeType,
} from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly prismaService: PrismaService) {}

  createUser(data: {
    email: string;
    name: string;
    password: string;
    phoneNumber?: string;
    roleId: string;
    status?: UserStatus;
  }): Promise<Omit<User, 'password' | 'totpSecret'>> {
    return this.prismaService.user.create({
      data,
      omit: { password: true, totpSecret: true },
    });
  }

  createUserIncludeRole(data: {
    email: string;
    name: string;
    phoneNumber?: string;
    roleId: string;
    avatar?: string | null;
  }): Promise<User & { role: Role }> {
    return this.prismaService.user.create({
      data,
      include: { role: true },
    });
  }

  findUniqueUserIncludeRole(
    where: { id: string } | { email: string },
  ): Promise<(User & { role: Role }) | null> {
    return this.prismaService.user.findUnique({
      where,
      include: { role: true },
    });
  }

  updateUser(
    where: { id: string } | { email: string },
    data: Prisma.UserUncheckedUpdateInput,
  ): Promise<User> {
    return this.prismaService.user.update({ where, data });
  }

  findRoleByName(name: string): Promise<Role | null> {
    return this.prismaService.role.findUnique({ where: { name } });
  }

  createVerificationCode(data: {
    email: string;
    code: string;
    token: string;
    type: VerificationCodeType;
    expiresAt: Date;
  }): Promise<VerificationCode> {
    return this.prismaService.verificationCode.create({ data });
  }

  findVerificationCodeByToken(token: string): Promise<VerificationCode | null> {
    return this.prismaService.verificationCode.findUnique({ where: { token } });
  }

  countVerificationCodesSince(email: string, type: VerificationCodeType, since: Date): Promise<number> {
    return this.prismaService.verificationCode.count({
      where: { email, type, createdAt: { gte: since } },
    });
  }

  findLatestVerificationCode(email: string, type: VerificationCodeType): Promise<VerificationCode | null> {
    return this.prismaService.verificationCode.findFirst({
      where: { email, type },
      orderBy: { createdAt: 'desc' },
    });
  }

  consumeActiveVerificationCodes(email: string, type: VerificationCodeType): Promise<{ count: number }> {
    return this.prismaService.verificationCode.updateMany({
      where: { email, type, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  }

  updateVerificationCode(
    id: string,
    data: Partial<Pick<VerificationCode, 'token' | 'verifiedAt' | 'consumedAt' | 'expiresAt'>>,
  ): Promise<VerificationCode> {
    return this.prismaService.verificationCode.update({ where: { id }, data });
  }

  incrementVerificationCodeAttempts(id: string): Promise<VerificationCode> {
    return this.prismaService.verificationCode.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  }

  createDevice(data: {
    userId: string;
    userAgent: string;
    ip: string;
    fingerprint?: string;
    isTrusted?: boolean;
    trustedAt?: Date;
  }): Promise<Device> {
    return this.prismaService.device.create({ data });
  }

  findTrustedDevice(userId: string, fingerprint: string): Promise<Device | null> {
    return this.prismaService.device.findFirst({
      where: { userId, fingerprint, isTrusted: true },
      orderBy: { lastActive: 'desc' },
    });
  }

  findDeviceByFingerprint(userId: string, fingerprint: string): Promise<Device | null> {
    return this.prismaService.device.findFirst({
      where: { userId, fingerprint },
      orderBy: { lastActive: 'desc' },
    });
  }

  updateDevice(id: string, data: Partial<Device>): Promise<Device> {
    return this.prismaService.device.update({ where: { id }, data });
  }

  // `tokenHash` = sha256(raw refresh token). The DB never stores the raw token.
  createRefreshToken(data: {
    tokenHash: string;
    userId: string;
    deviceId: string;
    expiresAt: Date;
  }): Promise<RefreshToken> {
    const { tokenHash, ...rest } = data;
    return this.prismaService.refreshToken.create({ data: { token: tokenHash, ...rest } });
  }

  findRefreshTokenIncludeUserRole(tokenHash: string): Promise<
    | (RefreshToken & {
        user: User & { role: Role };
      })
    | null
  > {
    return this.prismaService.refreshToken.findUnique({
      where: { token: tokenHash },
      include: { user: { include: { role: true } } },
    });
  }

  deleteRefreshToken(tokenHash: string): Promise<RefreshToken> {
    return this.prismaService.refreshToken.delete({ where: { token: tokenHash } });
  }

  deleteAllRefreshTokensOfUser(userId: string): Promise<{ count: number }> {
    return this.prismaService.refreshToken.deleteMany({ where: { userId } });
  }

  deleteRefreshTokensOfUserExcept(userId: string, exceptTokenHash: string): Promise<{ count: number }> {
    return this.prismaService.refreshToken.deleteMany({
      where: { userId, token: { not: exceptTokenHash } },
    });
  }

  // M4: atomic rotation. Delete the old token + create the new one in the SAME transaction, creating the new
  // one only when exactly 1 row is deleted (old token still valid). Two concurrent refreshes with the same token
  // → only 1 can delete → the other sees count=0 and is blocked at the caller (reuse → revoke family).
  // Returns null if the old token has already been rotated (no longer exists).
  async rotateRefreshTokenAtomic(data: {
    oldTokenHash: string;
    newTokenHash: string;
    userId: string;
    deviceId: string;
    expiresAt: Date;
  }): Promise<RefreshToken | null> {
    return this.prismaService.$transaction(async (tx) => {
      const deleted = await tx.refreshToken.deleteMany({ where: { token: data.oldTokenHash } });
      if (deleted.count === 0) return null;
      return tx.refreshToken.create({
        data: {
          token: data.newTokenHash,
          userId: data.userId,
          deviceId: data.deviceId,
          expiresAt: data.expiresAt,
        },
      });
    });
  }

  deactivateDevicesOfUserExcept(userId: string, exceptDeviceId?: string): Promise<{ count: number }> {
    return this.prismaService.device.updateMany({
      where: { userId, ...(exceptDeviceId ? { id: { not: exceptDeviceId } } : {}) },
      data: { isActive: false },
    });
  }
}
