import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AccessTokenGuard } from './guards/accessToken.guard';
import { AuthenticationGuard } from './guards/authentication.guard';
import { OptionalAuthGuard } from './guards/optionalAuth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AccessRepository } from './repository/access.repo';
import { CleanupRepository } from './repository/cleanup.repo';
import { SharedUserRepository } from './repository/sharedUser.repo';
import { ThrottleHitRepository } from './repository/throttle-hit.repo';
import { AccessService } from './service/access.service';
import { AiSweepScheduler } from './service/ai-sweep-scheduler.service';
import { CleanupService } from './service/cleanup.service';
import { EmailService } from './service/email.service';
import { HashingService } from './service/hashing.service';
import { InMemoryCacheService } from './service/in-memory-cache.service';
import { PostgresThrottlerStorage } from './service/postgres-throttler-storage.service';
import { TokenService } from './service/token.service';
import { TwoFactorAuthService } from './service/twoFactor.service';

@Global()
@Module({
  imports: [JwtModule],
  providers: [
    TokenService,
    HashingService,
    EmailService,
    TwoFactorAuthService,
    SharedUserRepository,
    AccessRepository,
    CleanupRepository,
    AccessService,
    InMemoryCacheService,
    CleanupService,
    AiSweepScheduler,
    ThrottleHitRepository,
    PostgresThrottlerStorage,
    AccessTokenGuard,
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
    AiSweepScheduler,
    CleanupService,
    PostgresThrottlerStorage,
  ],
})
export class SharedModule {}
