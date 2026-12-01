import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ZodSerializerDto } from 'nestjs-zod';
import envConfig from 'src/shared/config';
import {
  clearOauthStateCookie,
  clearRefreshCookie,
  readOauthStateCookie,
  readRefreshCookie,
  setOauthStateCookie,
  setRefreshCookie,
} from 'src/shared/cookie.helper';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { isPublish } from 'src/shared/decorators/auth.decorator';
import { Origin } from 'src/shared/decorators/origin.decorator';
import { UserAgent } from 'src/shared/decorators/userAgent.decorator';
import type { AccessTokenPayload } from 'src/shared/types/auth';
import {
  AuthSuccessResDTO,
  ChangePasswordBodyDTO,
  DisableTwoFactorBodyDTO,
  ForgotPasswordBodyDTO,
  ForgotPasswordVerifiedResDTO,
  GetMeResDTO,
  GoogleAuthUrlResDTO,
  LoginBodyDTO,
  MessageResDTO,
  OtpRequiredResDTO,
  RecoveryCodesResDTO,
  RefreshTokenResDTO,
  RegenerateRecoveryCodesBodyDTO,
  RegisterBodyDTO,
  ResendOtpBodyDTO,
  ResetPasswordBodyDTO,
  TwoFactorConfirmBodyDTO,
  TwoFactorSetupResponseDTO,
  UpdateOnboardingBodyDTO,
  UpdateOnboardingResDTO,
  UpdateProfileBodyDTO,
  UpdateProfileResDTO,
  VerifyForgotPasswordBodyDTO,
  VerifyOtpBodyDTO,
} from './auth.dto';
import { LoginResSchema } from './auth.model';
import { AuthService } from './auth.service';
import { GoogleService } from './google.service';

@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly googleService: GoogleService,
  ) {}

  @Get('me')
  @ZodSerializerDto(GetMeResDTO)
  getMe(@ActiveUser('userId') userId: string) {
    return this.authService.getMe(userId);
  }

  @Post('register')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(OtpRequiredResDTO)
  register(@Body() body: RegisterBodyDTO, @Origin() origin: string) {
    return this.authService.register({ ...body, origin });
  }

  @Post('register/verify')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ZodSerializerDto(AuthSuccessResDTO)
  async verifyRegister(
    @Body() body: VerifyOtpBodyDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refreshToken, ...result } = await this.authService.verifyRegister({ ...body, userAgent, ip });
    setRefreshCookie(res, refreshToken);
    return result;
  }

  @Post('login')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ZodSerializerDto(LoginResSchema)
  async login(
    @Body() body: LoginBodyDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Origin() origin: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login({ ...body, userAgent, ip, origin });
    if (result.status === 'success') {
      const { refreshToken, ...session } = result;
      setRefreshCookie(res, refreshToken);
      return session;
    }
    return result;
  }

  @Post('login/verify')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ZodSerializerDto(AuthSuccessResDTO)
  async verifyLogin(
    @Body() body: VerifyOtpBodyDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Origin() origin: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refreshToken, ...result } = await this.authService.verifyLogin({
      ...body,
      userAgent,
      ip,
      origin,
    });
    setRefreshCookie(res, refreshToken);
    return result;
  }

  @Post('otp/resend')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(OtpRequiredResDTO)
  resendOtp(@Body() body: ResendOtpBodyDTO) {
    return this.authService.resendOtp(body);
  }

  @Post('forgot-password')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(OtpRequiredResDTO)
  forgotPassword(@Body() body: ForgotPasswordBodyDTO, @Origin() origin: string) {
    return this.authService.forgotPassword({ ...body, origin });
  }

  @Post('forgot-password/verify')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ZodSerializerDto(ForgotPasswordVerifiedResDTO)
  verifyForgotPassword(@Body() body: VerifyForgotPasswordBodyDTO) {
    return this.authService.verifyForgotPassword(body);
  }

  @Post('forgot-password/reset')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(AuthSuccessResDTO)
  async resetPassword(
    @Body() body: ResetPasswordBodyDTO,
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refreshToken, ...result } = await this.authService.resetPassword({ ...body, userAgent, ip });
    setRefreshCookie(res, refreshToken);
    return result;
  }

  @Post('refresh-token')
  @isPublish()
  @HttpCode(HttpStatus.OK)
  @ZodSerializerDto(RefreshTokenResDTO)
  async refreshToken(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookie = readRefreshCookie(req);

    if (!cookie) throw new BadRequestException('Missing refresh token cookie');

    const tokens = await this.authService.refreshTokens(cookie);
    setRefreshCookie(res, tokens.refreshToken);

    return { accessToken: tokens.accessToken, user: tokens.user };
  }

  @Post('logout')
  @ZodSerializerDto(MessageResDTO)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookie = readRefreshCookie(req);
    clearRefreshCookie(res);

    if (!cookie) return { message: 'Logout successful' };

    return this.authService.logout(cookie);
  }

  @Get('google')
  @isPublish()
  @ZodSerializerDto(GoogleAuthUrlResDTO)
  getGoogleAuthLink(
    @UserAgent() userAgent: string,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { url, nonce } = this.googleService.getAuthorizationUrl({ userAgent, ip });
    setOauthStateCookie(res, nonce);
    return { url };
  }

  @Get('google/callback')
  @isPublish()
  async googleCallback(
    @Query() query: { code: string; state?: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      const { refreshToken } = await this.googleService.googleCallback({
        ...query,
        expectedNonce: readOauthStateCookie(req),
      });
      clearOauthStateCookie(res);
      setRefreshCookie(res, refreshToken);
      return res.redirect(envConfig.FRONTEND_URL);
    } catch {
      clearOauthStateCookie(res);
      return res.redirect(`${envConfig.FRONTEND_URL}/auth/error`);
    }
  }

  @Patch('me')
  @ZodSerializerDto(UpdateProfileResDTO)
  updateProfile(@Body() body: UpdateProfileBodyDTO, @ActiveUser('userId') userId: string) {
    return this.authService.updateProfile(userId, body);
  }

  @Patch('me/onboarding')
  @ZodSerializerDto(UpdateOnboardingResDTO)
  updateOnboarding(@Body() body: UpdateOnboardingBodyDTO, @ActiveUser('userId') userId: string) {
    return this.authService.updateOnboarding(userId, body);
  }

  @Post('change-password')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(MessageResDTO)
  changePassword(
    @Body() body: ChangePasswordBodyDTO,
    @ActiveUser() activeUser: AccessTokenPayload,
    @Req() req: Request,
  ) {
    return this.authService.changePassword({
      userId: activeUser.userId,
      deviceId: activeUser.deviceId,
      currentRefreshToken: readRefreshCookie(req),
      body,
    });
  }

  @Post('2fa/setup')
  @ZodSerializerDto(TwoFactorSetupResponseDTO)
  setupTwoFA(@ActiveUser('userId') userId: string) {
    return this.authService.setupTwoFactorAuth(userId);
  }

  @Post('2fa/confirm')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(RecoveryCodesResDTO)
  confirmTwoFA(@Body() body: TwoFactorConfirmBodyDTO, @ActiveUser('userId') userId: string) {
    return this.authService.confirmTwoFactorAuth({ ...body, userId });
  }

  @Post('2fa/disable')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(MessageResDTO)
  disableTwoFA(@Body() body: DisableTwoFactorBodyDTO, @ActiveUser('userId') userId: string) {
    return this.authService.disableTwoFA({ ...body, userId });
  }

  @Post('2fa/recovery-codes/regenerate')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ZodSerializerDto(RecoveryCodesResDTO)
  regenerateRecoveryCodes(
    @Body() body: RegenerateRecoveryCodesBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.authService.regenerateRecoveryCodes({ ...body, userId });
  }
}
