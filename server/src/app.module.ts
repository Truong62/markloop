import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ActivityModule } from './activity/activity.module';
import { AdminModule } from './admin/admin.module';
import { ApiKeyModule } from './apikey/apikey.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { FeatureRequestModule } from './feature-request/feature-request.module';
import { InternalModule } from './internal/internal.module';
import { InviteModule } from './invite/invite.module';
import { McpModule } from './mcp/mcp.module';
import { NotificationModule } from './notification/notification.module';
import { PinModule } from './pin/pin.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectModule } from './project/project.module';
import { PromptModule } from './prompt/prompt.module';
import { RealtimeModule } from './realtime/realtime.module';
import { PostgresThrottlerStorage } from './shared/service/postgres-throttler-storage.service';
import { SharedModule } from './shared/shared.module';
import { StorageModule } from './storage/storage.module';
import { VersionModule } from './version/version.module';
import { WorkspaceModule } from './workspace/workspace.module';

const DEFAULT_THROTTLE = { ttl: 60_000, limit: 30 };

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [PostgresThrottlerStorage],
      useFactory: (storage: PostgresThrottlerStorage) => ({ throttlers: [DEFAULT_THROTTLE], storage }),
    }),
    PrismaModule,
    SharedModule,
    ActivityModule,
    BillingModule,
    StorageModule,
    AuthModule,
    WorkspaceModule,
    ProjectModule,
    InviteModule,
    PinModule,
    NotificationModule,
    VersionModule,
    ApiKeyModule,
    McpModule,
    PromptModule,
    RealtimeModule,
    AdminModule,
    FeatureRequestModule,
    InternalModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
