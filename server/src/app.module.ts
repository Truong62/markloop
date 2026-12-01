import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { ActivityModule } from './activity/activity.module';
import { AdminModule } from './admin/admin.module';
import { ApiKeyModule } from './apikey/apikey.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { FeatureRequestModule } from './feature-request/feature-request.module';
import { InviteModule } from './invite/invite.module';
import { McpModule } from './mcp/mcp.module';
import { NotificationModule } from './notification/notification.module';
import { PinModule } from './pin/pin.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectModule } from './project/project.module';
import { PromptModule } from './prompt/prompt.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SharedModule } from './shared/shared.module';
import { StorageModule } from './storage/storage.module';
import { VersionModule } from './version/version.module';
import { WorkspaceModule } from './workspace/workspace.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 30 }]),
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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
