import {
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';

export const UserNotFoundException = new NotFoundException('User not found');

export const UserIdNotFoundException = new UnprocessableEntityException([
  { message: 'User not found', path: 'userId' },
]);

export const AccountBlockedException = new UnauthorizedException('Account is blocked');

export const RefreshTokenNotFoundException = new UnauthorizedException('Refresh token not found');

export const RefreshTokenReuseDetectedException = new UnauthorizedException('Refresh token reuse detected');

export const InvalidOAuthStateException = new UnauthorizedException('Invalid OAuth state');

export const AdminEmailNotAllowedException = new UnauthorizedException('email error');

export const GoogleEmailUnavailableError = new Error('Failed to retrieve email from Google account');

export const EmailAlreadyExistsException = new UnprocessableEntityException([
  { message: 'Email already exists', path: 'email' },
]);

export const EmailNotFoundException = new UnprocessableEntityException([
  { message: 'Email not found', path: 'email' },
]);

export const AccountNotVerifiedException = new UnprocessableEntityException([
  { message: 'Account is not verified. Please register again to verify your email.', path: 'email' },
]);

export const InvalidCredentialsException = new UnprocessableEntityException([
  { message: 'Invalid credentials', path: 'email' },
]);

export const InvalidEmailException = new UnprocessableEntityException([
  { message: 'Email not valid', path: 'email' },
]);

export const InvalidOtpTokenException = new UnprocessableEntityException([
  { message: 'Invalid or expired verification session', path: 'otpToken' },
]);

export const TooManyOtpAttemptsException = new UnprocessableEntityException([
  { message: 'Too many incorrect attempts. Please request a new code.', path: 'code' },
]);

export const OtpRateLimitedException = new HttpException(
  'Too many verification codes requested. Please try again later.',
  HttpStatus.TOO_MANY_REQUESTS,
);

export const OtpResendCooldownException = new HttpException(
  'Please wait before requesting another code.',
  HttpStatus.TOO_MANY_REQUESTS,
);

export const OtpSendFailedException = new UnprocessableEntityException([
  { message: 'Failed to send verification code', path: 'code' },
]);

export const InvalidResetTokenException = new UnprocessableEntityException([
  { message: 'Invalid or expired password reset session', path: 'otpToken' },
]);

export const TOTPAlreadyEnabledException = new UnprocessableEntityException([
  { message: 'TOTP already enabled', path: 'totpCode' },
]);

export const TOTPNotEnabledException = new UnprocessableEntityException([
  { message: 'TOTP not enabled', path: 'totpCode' },
]);

export const InvalidTOTPCodeException = new UnprocessableEntityException([
  { message: 'Invalid TOTP code', path: 'totpCode' },
]);

export const InvalidRecoveryCodeException = new UnprocessableEntityException([
  { message: 'Invalid recovery code', path: 'recoveryCode' },
]);

export const MissingTwoFactorCodeException = new UnprocessableEntityException([
  { message: 'A TOTP code or recovery code is required', path: 'totpCode' },
]);

export const InvalidOTPException = new UnprocessableEntityException([
  { message: 'Invalid or expired verification code', path: 'code' },
]);

export const ExpiredOTPException = new UnprocessableEntityException([
  { message: 'Verification code has expired', path: 'code' },
]);

export const MissingCurrentPasswordException = new UnprocessableEntityException([
  { message: 'Current password is required', path: 'currentPassword' },
]);

export const InvalidCurrentPasswordException = new UnprocessableEntityException([
  { message: 'Current password is incorrect', path: 'currentPassword' },
]);

export const PasswordUnchangedException = new UnprocessableEntityException([
  { message: 'New password must be different from the current password', path: 'newPassword' },
]);
