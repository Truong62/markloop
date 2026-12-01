import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repo';
import { AuthService } from './auth.service';
import { GoogleService } from './google.service';
import { OtpService } from './otp.service';
import { RolesService } from './roles.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, RolesService, GoogleService, OtpService],
})
export class AuthModule {}
