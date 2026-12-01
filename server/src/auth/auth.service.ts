import { Injectable, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import type { Role, User } from 'generated/prisma/client';
import { UserStatus, VerificationCodeType } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import envConfig from 'src/shared/config';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { HashingService } from 'src/shared/service/hashing.service';
import { TokenService } from 'src/shared/service/token.service';
import { TwoFactorAuthService } from 'src/shared/service/twoFactor.service';
import type { TokenPayload } from 'src/shared/types/auth';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  AccountNotVerifiedException,
  EmailAlreadyExistsException,
  EmailNotFoundException,
  InvalidCredentialsException,
  InvalidCurrentPasswordException,
  InvalidEmailException,
  InvalidOtpTokenException,
  InvalidRecoveryCodeException,
  InvalidResetTokenException,
  InvalidTOTPCodeException,
  MissingCurrentPasswordException,
  MissingTwoFactorCodeException,
  PasswordUnchangedException,
  TOTPAlreadyEnabledException,
  TOTPNotEnabledException,
  UserNotFoundException,
} from './auth.error';
import type {
  ChangePasswordBodyType,
  DisableTwoFactorBodyType,
  ForgotPasswordBodyType,
  LoginBodyType,
  OtpRequiredResponseType,
  RecoveryCodesResponseType,
  RegenerateRecoveryCodesBodyType,
  RegisterBodyType,
  ResendOtpBodyType,
  ResetPasswordBodyType,
  TotpRequiredResponseType,
  TwoFactorConfirmBodyType,
  TwoFactorSetupResponseType,
  UpdateOnboardingBodyType,
  UpdateProfileBodyType,
  VerifyForgotPasswordBodyType,
  VerifyOtpBodyType,
} from './auth.model';
import { AuthRepository } from './auth.repo';
import { OtpService } from './otp.service';
import { RolesService } from './roles.service';

type RequestContext = { userAgent: string; ip: string };

type OriginContext = { origin: string };

type SessionResult = {
  status: 'success';
  accessToken: string;
  refreshToken: string;
  user: Omit<User, 'password' | 'totpSecret'> & { roleName: string };
};

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly rolesService: RolesService,
    private readonly tokenService: TokenService,
    private readonly hashingService: HashingService,
    private readonly sharedUserRepository: SharedUserRepository,
    private readonly twoFactorAuthService: TwoFactorAuthService,
    private readonly otpService: OtpService,
    private readonly activityService: ActivityService,
  ) {}

  async getMe(userId: string) {
    const user = await this.sharedUserRepository.findUniqueWithRole({ id: userId });
    if (!user) throw UserNotFoundException;
    const { password, totpSecret, role, ...safeUser } = user;
    return {
      ...safeUser,
      hasPassword: password !== null,
      twoFactorEnabled: totpSecret !== null,
      roleName: role.name,
      avatar: keyToPublicUrl(safeUser.avatar),
    };
  }

  async register(body: RegisterBodyType & OriginContext): Promise<OtpRequiredResponseType> {
    if (this.isAdminEmail(body.email)) throw InvalidEmailException;

    const existing = await this.sharedUserRepository.findUnique({ email: body.email });
    if (existing && existing.status !== UserStatus.PENDING) throw EmailAlreadyExistsException;

    const [clientRoleId, hashedPassword] = await Promise.all([
      this.rolesService.getClientRoleId(),
      this.hashingService.hashPassword(body.password),
    ]);

    if (existing) {
      await this.authRepository.updateUser(
        { id: existing.id },
        {
          name: body.name,
          password: hashedPassword,
          phoneNumber: body.phoneNumber ?? null,
        },
      );
    } else {
      await this.authRepository.createUser({
        email: body.email,
        name: body.name,
        phoneNumber: body.phoneNumber,
        password: hashedPassword,
        roleId: clientRoleId,
        status: UserStatus.PENDING,
      });
    }

    return this.otpService.issue({ email: body.email, type: VerificationCodeType.REGISTER });
  }

  async verifyRegister(body: VerifyOtpBodyType & RequestContext): Promise<SessionResult> {
    const otp = await this.otpService.verify({
      otpToken: body.otpToken,
      code: body.code,
      type: VerificationCodeType.REGISTER,
    });

    const user = await this.authRepository.findUniqueUserIncludeRole({ email: otp.email });
    if (!user || user.status !== UserStatus.PENDING) throw InvalidOtpTokenException;

    await Promise.all([
      this.authRepository.updateUser({ id: user.id }, { status: UserStatus.ACTIVE }),
      this.otpService.consume(otp.id),
    ]);

    this.activityService.log(user.id, 'auth.register', { ip: body.ip, userAgent: body.userAgent });

    return this.createSession({ user, ...body });
  }

  async login(
    body: LoginBodyType & RequestContext & OriginContext,
  ): Promise<SessionResult | OtpRequiredResponseType | TotpRequiredResponseType> {
    this.assertOriginEmailConsistency(body.email, body.origin);

    const user = await this.authRepository.findUniqueUserIncludeRole({ email: body.email });
    if (!user || !user.password) throw InvalidCredentialsException;

    const isPasswordValid = await this.hashingService.comparePassword(body.password, user.password);
    if (!isPasswordValid) throw InvalidCredentialsException;

    if (user.status === UserStatus.PENDING) throw AccountNotVerifiedException;
    if (user.status === UserStatus.BLOCKED) throw new UnauthorizedException('Account is blocked');

    // 2FA enabled: replace the email OTP with a TOTP (or recovery) code. Ask for it when absent, otherwise
    // verify and issue the session directly — same flow for clients, admins and trusted devices.
    if (user.totpSecret) {
      if (!body.totpCode && !body.recoveryCode) return { status: 'require_totp' };
      await this.verifyTotpOrRecovery(user, body.totpCode, body.recoveryCode);
      return this.createSession({
        user,
        userAgent: body.userAgent,
        ip: body.ip,
        fingerprint: body.fingerprint,
      });
    }

    // Admins sign in directly without the email OTP step (TOTP 2FA still enforced below if enabled).
    if (user.role.name === ROLE_NAME.ADMIN) {
      this.assertTotpIfEnabled(user, body.totpCode);
      return this.createSession({
        user,
        userAgent: body.userAgent,
        ip: body.ip,
        fingerprint: body.fingerprint,
      });
    }

    if (body.fingerprint) {
      const trustedDevice = await this.authRepository.findTrustedDevice(user.id, body.fingerprint);
      if (trustedDevice) {
        // Trusted device skips the email OTP, but 2FA (if enabled) must still be enforced here.
        this.assertTotpIfEnabled(user, body.totpCode);
        return this.createSession({
          user,
          userAgent: body.userAgent,
          ip: body.ip,
          fingerprint: body.fingerprint,
        });
      }
    }

    return this.otpService.issue({ email: user.email, type: VerificationCodeType.LOGIN });
  }

  // Enforce the TOTP second factor when the account has 2FA enabled. Throws if the code is missing or invalid.
  private assertTotpIfEnabled(user: User, totpCode?: string): void {
    if (!user.totpSecret) return;
    if (!totpCode) throw InvalidTOTPCodeException;
    const ok = this.twoFactorAuthService.verifyTOTP({
      email: user.email,
      secret: user.totpSecret,
      token: totpCode,
    });
    if (!ok) throw InvalidTOTPCodeException;
  }

  // Verify the account's second factor via TOTP or a single-use recovery code. Callers guarantee 2FA is on
  // (totpSecret is set). Accepts a minimal shape so both the login and settings flows can pass their user.
  private async verifyTotpOrRecovery(
    user: { id: string; email: string; totpSecret: string | null; recoveryCodes: string[] },
    totpCode?: string,
    recoveryCode?: string,
  ): Promise<void> {
    if (totpCode) {
      const ok = this.twoFactorAuthService.verifyTOTP({
        email: user.email,
        secret: user.totpSecret!,
        token: totpCode,
      });
      if (!ok) throw InvalidTOTPCodeException;
      return;
    }
    if (recoveryCode) {
      await this.consumeRecoveryCode(user, recoveryCode);
      return;
    }
    throw MissingTwoFactorCodeException;
  }

  private async consumeRecoveryCode(
    user: { id: string; recoveryCodes: string[] },
    recoveryCode: string,
  ): Promise<void> {
    const hash = this.twoFactorAuthService.hashRecoveryCode(recoveryCode);
    if (!user.recoveryCodes.includes(hash)) throw InvalidRecoveryCodeException;
    await this.authRepository.updateUser(
      { id: user.id },
      { recoveryCodes: user.recoveryCodes.filter((code) => code !== hash) },
    );
  }

  async verifyLogin(body: VerifyOtpBodyType & RequestContext & OriginContext): Promise<SessionResult> {
    const otp = await this.otpService.verify({
      otpToken: body.otpToken,
      code: body.code,
      type: VerificationCodeType.LOGIN,
    });

    this.assertOriginEmailConsistency(otp.email, body.origin);

    const user = await this.authRepository.findUniqueUserIncludeRole({ email: otp.email });
    if (!user || user.status !== UserStatus.ACTIVE) throw InvalidOtpTokenException;

    // Enforce the TOTP second factor (if enabled) alongside the email OTP before issuing a session.
    this.assertTotpIfEnabled(user, body.totpCode);

    await this.otpService.consume(otp.id);

    return this.createSession({ user, ...body });
  }

  async forgotPassword(body: ForgotPasswordBodyType & OriginContext): Promise<OtpRequiredResponseType> {
    this.assertOriginEmailConsistency(body.email, body.origin);

    const user = await this.sharedUserRepository.findUnique({ email: body.email });
    if (!user || user.status === UserStatus.PENDING) throw EmailNotFoundException;

    return this.otpService.issue({ email: user.email, type: VerificationCodeType.FORGOT_PASSWORD });
  }

  async verifyForgotPassword(body: VerifyForgotPasswordBodyType) {
    const otp = await this.otpService.verify({
      otpToken: body.otpToken,
      code: body.code,
      type: VerificationCodeType.FORGOT_PASSWORD,
    });

    const { expiresIn } = await this.otpService.markVerified(otp.id);
    return { status: 'verified' as const, otpToken: body.otpToken, expiresIn };
  }

  async resetPassword(body: ResetPasswordBodyType & RequestContext): Promise<SessionResult> {
    const code = await this.authRepository.findVerificationCodeByToken(body.otpToken);
    const isValidResetToken =
      code &&
      code.type === VerificationCodeType.FORGOT_PASSWORD &&
      code.verifiedAt &&
      !code.consumedAt &&
      code.expiresAt > new Date();
    if (!isValidResetToken) throw InvalidResetTokenException;

    const user = await this.authRepository.findUniqueUserIncludeRole({ email: code.email });
    if (!user) throw InvalidResetTokenException;

    const hashed = await this.hashingService.hashPassword(body.newPassword);
    await Promise.all([
      this.authRepository.updateUser({ id: user.id }, { password: hashed, passwordChangedAt: new Date() }),
      this.otpService.consume(code.id),
      this.authRepository.deleteAllRefreshTokensOfUser(user.id),
      this.authRepository.deactivateDevicesOfUserExcept(user.id),
    ]);

    return this.createSession({
      user,
      userAgent: body.userAgent,
      ip: body.ip,
      fingerprint: body.fingerprint,
    });
  }

  resendOtp(body: ResendOtpBodyType): Promise<OtpRequiredResponseType> {
    return this.otpService.resend(body.otpToken);
  }

  private isAdminEmail(email: string): boolean {
    return email.toLowerCase().endsWith(`@${envConfig.ADMIN_EMAIL_DOMAIN.toLowerCase()}`);
  }

  private assertOriginEmailConsistency(email: string, origin: string): void {
    const isAdminEmail = this.isAdminEmail(email);
    const fromAdminOrigin = origin === envConfig.ADMIN_ORIGIN;
    if (isAdminEmail !== fromAdminOrigin) throw InvalidEmailException;
  }

  private async createSession(args: {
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

    this.activityService.log(args.user.id, 'auth.login', {
      ip: args.ip,
      userAgent: args.userAgent,
    });

    const { password, totpSecret, role, ...safeUser } = args.user;
    void password;
    void totpSecret;
    return { status: 'success', ...tokens, user: { ...safeUser, roleName: role.name } };
  }

  async generateTokens(payload: TokenPayload): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = this.tokenService.signAccessToken(payload);
    const refreshToken = this.tokenService.signRefreshToken({
      userId: payload.userId,
    });

    const decoded = await this.tokenService.verifyRefreshToken(refreshToken);
    await this.authRepository.createRefreshToken({
      tokenHash: this.tokenService.hashRefreshToken(refreshToken),
      deviceId: payload.deviceId,
      userId: payload.userId,
      expiresAt: new Date(decoded.exp * 1000),
    });

    return { accessToken, refreshToken };
  }

  async refreshTokens(refreshToken: string) {
    try {
      const payload = await this.tokenService.verifyRefreshToken(refreshToken);
      const tokenHash = this.tokenService.hashRefreshToken(refreshToken);
      const existing = await this.authRepository.findRefreshTokenIncludeUserRole(tokenHash);
      if (!existing) {
        // Valid JWT but absent from DB: either (a) already rotated (replay → possible theft) →
        // revoke the whole family to block it; or (b) deleted due to a password change → don't nuke (avoid wrongly breaking sessions).
        const user = await this.sharedUserRepository.findUnique({ id: payload.userId });
        const issuedBeforePasswordChange =
          !!user?.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime();
        if (!issuedBeforePasswordChange) {
          await this.authRepository.deleteAllRefreshTokensOfUser(payload.userId);
        }
        throw new UnauthorizedException('Refresh token not found');
      }

      // Prevent a BLOCKED user from renewing their session via refresh.
      if (existing.user.status === UserStatus.BLOCKED) {
        await this.authRepository.deleteAllRefreshTokensOfUser(payload.userId);
        throw new UnauthorizedException('Account is blocked');
      }

      // Sign a new token + rotate ATOMICALLY (delete old + create new in one transaction). Two concurrent refreshes with the same token
      // → only one can delete the old row; the other gets null → treated as reuse → revoke the family.
      const newRefreshToken = this.tokenService.signRefreshToken({ userId: payload.userId });
      const decoded = await this.tokenService.verifyRefreshToken(newRefreshToken);
      const rotated = await this.authRepository.rotateRefreshTokenAtomic({
        oldTokenHash: tokenHash,
        newTokenHash: this.tokenService.hashRefreshToken(newRefreshToken),
        userId: payload.userId,
        deviceId: existing.deviceId,
        expiresAt: new Date(decoded.exp * 1000),
      });
      if (!rotated) {
        await this.authRepository.deleteAllRefreshTokensOfUser(payload.userId);
        throw new UnauthorizedException('Refresh token reuse detected');
      }

      const accessToken = this.tokenService.signAccessToken({
        userId: payload.userId,
        deviceId: existing.deviceId,
        roleId: existing.user.roleId,
        roleName: existing.user.role.name,
      });
      await this.authRepository.updateDevice(existing.deviceId, { isActive: true });

      const { password, totpSecret, role, ...safeUser } = existing.user;
      void password;
      void totpSecret;
      return {
        accessToken,
        refreshToken: newRefreshToken,
        user: { ...safeUser, roleName: role.name, avatar: keyToPublicUrl(safeUser.avatar) },
      };
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException(e instanceof Error ? e.message : 'Invalid refresh token');
    }
  }

  async logout(refreshToken: string) {
    try {
      await this.tokenService.verifyRefreshToken(refreshToken);
      const tokenHash = this.tokenService.hashRefreshToken(refreshToken);
      const existing = await this.authRepository.findRefreshTokenIncludeUserRole(tokenHash);
      if (!existing) {
        throw new UnauthorizedException('Refresh token not found');
      }
      await Promise.all([
        this.authRepository.deleteRefreshToken(tokenHash),
        this.authRepository.updateDevice(existing.deviceId, {
          isActive: false,
        }),
      ]);
      return { message: 'Logout successful' };
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException(e instanceof Error ? e.message : 'Invalid refresh token');
    }
  }

  async changePassword(args: {
    userId: string;
    deviceId: string;
    currentRefreshToken?: string;
    body: ChangePasswordBodyType;
  }) {
    const user = await this.sharedUserRepository.findUnique({ id: args.userId });
    if (!user) throw UserNotFoundException;

    if (user.password) {
      if (!args.body.currentPassword) throw MissingCurrentPasswordException;
      const isCurrentValid = await this.hashingService.comparePassword(
        args.body.currentPassword,
        user.password,
      );
      if (!isCurrentValid) throw InvalidCurrentPasswordException;
      const isSameAsCurrent = await this.hashingService.comparePassword(args.body.newPassword, user.password);
      if (isSameAsCurrent) throw PasswordUnchangedException;
    }

    const hashed = await this.hashingService.hashPassword(args.body.newPassword);
    await Promise.all([
      this.authRepository.updateUser({ id: user.id }, { password: hashed, passwordChangedAt: new Date() }),
      args.currentRefreshToken
        ? this.authRepository.deleteRefreshTokensOfUserExcept(
            user.id,
            this.tokenService.hashRefreshToken(args.currentRefreshToken),
          )
        : this.authRepository.deleteAllRefreshTokensOfUser(user.id),
      this.authRepository.deactivateDevicesOfUserExcept(user.id, args.deviceId),
    ]);
    return { message: 'Password changed successfully' };
  }

  // Generate a candidate secret + provisioning URI. NOT persisted yet — the client must call confirm with a
  // valid code first, so an unverified (mistyped / never-scanned) secret can't silently lock 2FA on.
  async setupTwoFactorAuth(userId: string): Promise<TwoFactorSetupResponseType> {
    const user = await this.sharedUserRepository.findUnique({ id: userId });
    if (!user) {
      throw new UnprocessableEntityException([{ message: 'User not found', path: 'userId' }]);
    }
    if (user.totpSecret) throw TOTPAlreadyEnabledException;

    const { uri, secret } = this.twoFactorAuthService.generateTOTP(user.email);
    return { uri, secret };
  }

  // Activate 2FA only after the user proves they can produce a code from the candidate secret.
  // Returns single-use recovery codes ONCE — only their hashes are persisted.
  async confirmTwoFactorAuth(
    data: TwoFactorConfirmBodyType & { userId: string },
  ): Promise<RecoveryCodesResponseType> {
    const user = await this.sharedUserRepository.findUnique({ id: data.userId });
    if (!user) {
      throw new UnprocessableEntityException([{ message: 'User not found', path: 'userId' }]);
    }
    if (user.totpSecret) throw TOTPAlreadyEnabledException;

    const ok = this.twoFactorAuthService.verifyTOTP({
      email: user.email,
      secret: data.secret,
      token: data.totpCode,
    });
    if (!ok) throw InvalidTOTPCodeException;

    const { plain, hashes } = this.twoFactorAuthService.generateRecoveryCodes();
    await this.authRepository.updateUser({ id: user.id }, { totpSecret: data.secret, recoveryCodes: hashes });
    return { recoveryCodes: plain };
  }

  // Issue a fresh set of recovery codes (invalidating the old ones), gated by a valid TOTP code.
  async regenerateRecoveryCodes(
    data: RegenerateRecoveryCodesBodyType & { userId: string },
  ): Promise<RecoveryCodesResponseType> {
    const user = await this.sharedUserRepository.findUnique({ id: data.userId });
    if (!user) throw UserNotFoundException;
    if (!user.totpSecret) throw TOTPNotEnabledException;

    const ok = this.twoFactorAuthService.verifyTOTP({
      email: user.email,
      secret: user.totpSecret,
      token: data.totpCode,
    });
    if (!ok) throw InvalidTOTPCodeException;

    const { plain, hashes } = this.twoFactorAuthService.generateRecoveryCodes();
    await this.authRepository.updateUser({ id: user.id }, { recoveryCodes: hashes });
    return { recoveryCodes: plain };
  }

  async disableTwoFA(data: DisableTwoFactorBodyType & { userId: string }) {
    const user = await this.sharedUserRepository.findUnique({
      id: data.userId,
    });
    if (!user) {
      throw new UnprocessableEntityException([{ message: 'User not found', path: 'userId' }]);
    }
    if (!user.totpSecret) throw TOTPNotEnabledException;

    // Accept a recovery code too, so a user who lost their authenticator can still turn 2FA off.
    await this.verifyTotpOrRecovery(user, data.totpCode, data.recoveryCode);

    await this.authRepository.updateUser({ id: user.id }, { totpSecret: null, recoveryCodes: [] });
    return { message: 'Two-factor authentication disabled' };
  }

  updateProfile(userId: string, body: UpdateProfileBodyType) {
    const data: { name?: string; avatar?: string | null } = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.avatar !== undefined) data.avatar = keyToPublicUrl(body.avatar);
    return this.authRepository.updateUser({ id: userId }, data);
  }

  async updateOnboarding(userId: string, body: UpdateOnboardingBodyType) {
    const user = await this.sharedUserRepository.findUnique({ id: userId });
    if (!user) throw UserNotFoundException;

    const mergedOnboarding = { ...user.onboarding, ...body };
    const isFirstCompletion =
      (body.completed === true || body.skipped === true) && !user.onboardingCompletedAt;

    const updated = await this.authRepository.updateUser(
      { id: userId },
      {
        onboarding: mergedOnboarding,
        ...(isFirstCompletion ? { onboardingCompletedAt: new Date() } : {}),
      },
    );

    // Every call (not just completion) is logged — step + answers as metadata builds the
    // view/drop-off funnel and captures role/teamSize/goal/tool answers for user profiling.
    this.activityService.log(userId, 'onboarding.step', { metadata: body });
    if (isFirstCompletion) {
      this.activityService.log(userId, 'onboarding.completed');
    }

    return { onboarding: updated.onboarding, onboardingCompletedAt: updated.onboardingCompletedAt };
  }
}
