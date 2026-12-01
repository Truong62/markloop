import { createZodDto } from 'nestjs-zod';
import z from 'zod';
import {
  AuthSuccessResponseSchema,
  ChangePasswordBodySchema,
  DisableTwoFactorBodySchema,
  ForgotPasswordBodySchema,
  ForgotPasswordVerifiedResSchema,
  GetMeResSchema,
  LoginBodySchema,
  OtpRequiredResponseSchema,
  RecoveryCodesResponseSchema,
  RefreshTokenResSchema,
  RegenerateRecoveryCodesBodySchema,
  RegisterBodySchema,
  ResendOtpBodySchema,
  ResetPasswordBodySchema,
  TwoFactorConfirmBodySchema,
  TwoFactorSetupResponseSchema,
  UpdateOnboardingBodySchema,
  UpdateOnboardingResSchema,
  UpdateProfileBodySchema,
  UpdateProfileResSchema,
  VerifyForgotPasswordBodySchema,
  VerifyOtpBodySchema,
} from './auth.model';

export class RegisterBodyDTO extends createZodDto(RegisterBodySchema) {}
export class VerifyOtpBodyDTO extends createZodDto(VerifyOtpBodySchema) {}
export class LoginBodyDTO extends createZodDto(LoginBodySchema) {}
export class OtpRequiredResDTO extends createZodDto(OtpRequiredResponseSchema) {}
export class AuthSuccessResDTO extends createZodDto(AuthSuccessResponseSchema) {}
export class ResendOtpBodyDTO extends createZodDto(ResendOtpBodySchema) {}
export class ForgotPasswordBodyDTO extends createZodDto(ForgotPasswordBodySchema) {}
export class VerifyForgotPasswordBodyDTO extends createZodDto(VerifyForgotPasswordBodySchema) {}
export class ForgotPasswordVerifiedResDTO extends createZodDto(ForgotPasswordVerifiedResSchema) {}
export class ResetPasswordBodyDTO extends createZodDto(ResetPasswordBodySchema) {}
export class UpdateProfileBodyDTO extends createZodDto(UpdateProfileBodySchema) {}
export class UpdateProfileResDTO extends createZodDto(UpdateProfileResSchema) {}
export class UpdateOnboardingBodyDTO extends createZodDto(UpdateOnboardingBodySchema) {}
export class UpdateOnboardingResDTO extends createZodDto(UpdateOnboardingResSchema) {}
export class RefreshTokenResDTO extends createZodDto(RefreshTokenResSchema) {}
export class ChangePasswordBodyDTO extends createZodDto(ChangePasswordBodySchema) {}
export class GetMeResDTO extends createZodDto(GetMeResSchema) {}
export class DisableTwoFactorBodyDTO extends createZodDto(DisableTwoFactorBodySchema) {}
export class TwoFactorConfirmBodyDTO extends createZodDto(TwoFactorConfirmBodySchema) {}
export class TwoFactorSetupResponseDTO extends createZodDto(TwoFactorSetupResponseSchema) {}
export class RegenerateRecoveryCodesBodyDTO extends createZodDto(RegenerateRecoveryCodesBodySchema) {}
export class RecoveryCodesResDTO extends createZodDto(RecoveryCodesResponseSchema) {}
export class MessageResDTO extends createZodDto(z.object({ message: z.string() })) {}
export class GoogleAuthUrlResDTO extends createZodDto(z.object({ url: z.string() })) {}
