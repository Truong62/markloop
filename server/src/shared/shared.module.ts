import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AccessTokenGuard } from './guards/accessToken.guard';
import { ApiKeyGuard } from './guards/apiKey.guard';
import { AuthenticationGuard } from './guards/authentication.guard';
import { OptionalAuthGuard } from './guards/optionalAuth.guard';
import { RolesGuard } from './guards/roles.guard';
import { SharedUserRepository } from './repository/sharedUser.repo';
import { AccessService } from './service/access.service';
import { CleanupService } from './service/cleanup.service';
import { EmailService } from './service/email.service';
import { HashingService } from './service/hashing.service';
import { InMemoryCacheService } from './service/in-memory-cache.service';
import { TokenService } from './service/token.service';
import { TwoFactorAuthService } from './service/twoFactor.service';

@Global()
@Module({
  imports: [PrismaModule, JwtModule],
  providers: [
    TokenService,
    HashingService,
    EmailService,
    TwoFactorAuthService,
    SharedUserRepository,
    AccessService,
    InMemoryCacheService,
    CleanupService,
    AccessTokenGuard,
    ApiKeyGuard,
    AuthenticationGuard,
    OptionalAuthGuard,
    RolesGuard,
    // ThrottlerGuard runs first (blocks DoS before auth) — applies to every route, including /mcp.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthenticationGuard },
    { provide: APP_GUARD, useClass: OptionalAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [
    TokenService,
    HashingService,
    EmailService,
    TwoFactorAuthService,
    SharedUserRepository,
    AccessService,
    InMemoryCacheService,
  ],
})
export class SharedModule {}
