import { Injectable } from '@nestjs/common';
import type { User } from 'generated/prisma/client';
import { UserStatus, VerificationCodeType } from 'generated/prisma/client';
import { ActivityService } from 'src/activity/activity.service';
import envConfig from 'src/shared/config';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { HashingService } from 'src/shared/service/hashing.service';
import { TokenService } from 'src/shared/service/token.service';
import { TwoFactorAuthService } from 'src/shared/service/twoFactor.service';
import { keyToPublicUrl } from 'src/storage/object-url';
import {
  AccountBlockedException,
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
  UserIdNotFoundException,
  UserNotFoundException,
} from './auth.error';
import { isAdminEmail, omitSecrets } from './auth.helper';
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
import { SessionService, type SessionResult } from './session.service';

type RequestContext = { userAgent: string; ip: string };

type OriginContext = { origin: string };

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
    private readonly sessionService: SessionService,
  ) {}

  async getMe(userId: string) {
    const user = await this.sharedUserRepository.findUniqueWithRole({ id: userId });
    if (!user) throw UserNotFoundException;
    const { role, ...safeUser } = omitSecrets(user);
    return {
      ...safeUser,
      hasPassword: user.password !== null,
      twoFactorEnabled: user.totpSecret !== null,
      roleName: role.name,
      avatar: keyToPublicUrl(safeUser.avatar),
    };
  }

  async register(body: RegisterBodyType & OriginContext): Promise<OtpRequiredResponseType> {
    if (isAdminEmail(body.email)) throw InvalidEmailException;

    const existingUser = await this.sharedUserRepository.findUnique({ email: body.email });
    if (existingUser && existingUser.status !== UserStatus.PENDING) throw EmailAlreadyExistsException;

    const [clientRoleId, hashedPassword] = await Promise.all([
      this.rolesService.getClientRoleId(),
      this.hashingService.hashPassword(body.password),
    ]);

    if (existingUser) {
      await this.authRepository.updateUser(
        { id: existingUser.id },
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

    await this.activityService.log(user.id, 'auth.register', { ip: body.ip, userAgent: body.userAgent });

    return this.sessionService.createSession({ user, ...body });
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
    if (user.status === UserStatus.BLOCKED) throw AccountBlockedException;

    const sessionArgs = { user, userAgent: body.userAgent, ip: body.ip, fingerprint: body.fingerprint };

    if (user.totpSecret) {
      if (!body.totpCode && !body.recoveryCode) return { status: 'require_totp' };
      await this.verifyTotpOrRecovery(user, user.totpSecret, body);
      return this.sessionService.createSession(sessionArgs);
    }

    const isAdmin = user.role.name === ROLE_NAME.ADMIN;
    if (isAdmin || (await this.hasTrustedDevice(user.id, body.fingerprint))) {
      return this.sessionService.createSession(sessionArgs);
    }

    return this.otpService.issue({ email: user.email, type: VerificationCodeType.LOGIN });
  }

  private async hasTrustedDevice(userId: string, fingerprint?: string): Promise<boolean> {
    if (!fingerprint) return false;
    return Boolean(await this.authRepository.findTrustedDevice(userId, fingerprint));
  }

  private assertValidTotpCode(email: string, secret: string, totpCode: string): void {
    const isValid = this.twoFactorAuthService.verifyTOTP({ email, secret, token: totpCode });
    if (!isValid) throw InvalidTOTPCodeException;
  }

  private assertTotpIfEnabled(user: User, totpCode?: string): void {
    if (!user.totpSecret) return;
    if (!totpCode) throw InvalidTOTPCodeException;
    this.assertValidTotpCode(user.email, user.totpSecret, totpCode);
  }

  private async verifyTotpOrRecovery(
    user: { id: string; email: string; recoveryCodes: string[] },
    totpSecret: string,
    codes: { totpCode?: string; recoveryCode?: string },
  ): Promise<void> {
    if (codes.totpCode) return this.assertValidTotpCode(user.email, totpSecret, codes.totpCode);
    if (codes.recoveryCode) return this.consumeRecoveryCode(user, codes.recoveryCode);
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

    return this.sessionService.createSession({ user, ...body });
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

    const hashedPassword = await this.hashingService.hashPassword(body.newPassword);
    await Promise.all([
      this.authRepository.updateUser(
        { id: user.id },
        { password: hashedPassword, passwordChangedAt: new Date() },
      ),
      this.otpService.consume(code.id),
      this.authRepository.deleteAllRefreshTokensOfUser(user.id),
      this.authRepository.deactivateDevicesOfUserExcept(user.id),
    ]);

    return this.sessionService.createSession({
      user,
      userAgent: body.userAgent,
      ip: body.ip,
      fingerprint: body.fingerprint,
    });
  }

  resendOtp(body: ResendOtpBodyType): Promise<OtpRequiredResponseType> {
    return this.otpService.resend(body.otpToken);
  }

  private assertOriginEmailConsistency(email: string, origin: string): void {
    const isFromAdminOrigin = origin === envConfig.ADMIN_ORIGIN;
    if (isAdminEmail(email) !== isFromAdminOrigin) throw InvalidEmailException;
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

    const hashedPassword = await this.hashingService.hashPassword(args.body.newPassword);
    await Promise.all([
      this.authRepository.updateUser(
        { id: user.id },
        { password: hashedPassword, passwordChangedAt: new Date() },
      ),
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
    if (!user) throw UserIdNotFoundException;
    if (user.totpSecret) throw TOTPAlreadyEnabledException;

    const { uri, secret } = this.twoFactorAuthService.generateTOTP(user.email);
    return { uri, secret };
  }

  async confirmTwoFactorAuth(
    body: TwoFactorConfirmBodyType & { userId: string },
  ): Promise<RecoveryCodesResponseType> {
    const user = await this.sharedUserRepository.findUnique({ id: body.userId });
    if (!user) throw UserIdNotFoundException;
    if (user.totpSecret) throw TOTPAlreadyEnabledException;

    this.assertValidTotpCode(user.email, body.secret, body.totpCode);

    const { plain, hashes } = this.twoFactorAuthService.generateRecoveryCodes();
    await this.authRepository.updateUser({ id: user.id }, { totpSecret: body.secret, recoveryCodes: hashes });
    return { recoveryCodes: plain };
  }

  async regenerateRecoveryCodes(
    body: RegenerateRecoveryCodesBodyType & { userId: string },
  ): Promise<RecoveryCodesResponseType> {
    const user = await this.sharedUserRepository.findUnique({ id: body.userId });
    if (!user) throw UserNotFoundException;
    if (!user.totpSecret) throw TOTPNotEnabledException;

    this.assertValidTotpCode(user.email, user.totpSecret, body.totpCode);

    const { plain, hashes } = this.twoFactorAuthService.generateRecoveryCodes();
    await this.authRepository.updateUser({ id: user.id }, { recoveryCodes: hashes });
    return { recoveryCodes: plain };
  }

  async disableTwoFactorAuth(body: DisableTwoFactorBodyType & { userId: string }) {
    const user = await this.sharedUserRepository.findUnique({ id: body.userId });
    if (!user) throw UserIdNotFoundException;
    if (!user.totpSecret) throw TOTPNotEnabledException;

    await this.verifyTotpOrRecovery(user, user.totpSecret, body);

    await this.authRepository.updateUser({ id: user.id }, { totpSecret: null, recoveryCodes: [] });
    return { message: 'Two-factor authentication disabled' };
  }

  async updateProfile(userId: string, body: UpdateProfileBodyType) {
    const updatedUser = await this.authRepository.updateUser(
      { id: userId },
      { name: body.name, avatar: body.avatar === undefined ? undefined : keyToPublicUrl(body.avatar) },
    );
    return omitSecrets(updatedUser);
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
    await this.activityService.log(userId, 'onboarding.step', { metadata: body });
    if (isFirstCompletion) {
      await this.activityService.log(userId, 'onboarding.completed');
    }

    return { onboarding: updated.onboarding, onboardingCompletedAt: updated.onboardingCompletedAt };
  }
}
