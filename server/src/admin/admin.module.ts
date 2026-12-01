import { Module } from '@nestjs/common';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { WorkspaceRepository } from 'src/workspace/workspace.repo';
import { AdminActivityController } from './admin-activity.controller';
import { AdminActivityService } from './admin-activity.service';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditService } from './admin-audit.service';
import { AdminBillingController } from './admin-billing.controller';
import { AdminBillingService } from './admin-billing.service';
import { AdminFeatureRequestController } from './admin-feature-request.controller';
import { AdminFeatureRequestRepo } from './admin-feature-request.repo';
import { AdminFeatureRequestService } from './admin-feature-request.service';
import { AdminProjectController } from './admin-project.controller';
import { AdminProjectService } from './admin-project.service';
import { AdminStatsController } from './admin-stats.controller';
import { AdminStatsService } from './admin-stats.service';
import { AdminUserController } from './admin-user.controller';
import { AdminUserRepo } from './admin-user.repo';
import { AdminUserService } from './admin-user.service';
import { AdminWorkspaceController } from './admin-workspace.controller';
import { AdminWorkspaceService } from './admin-workspace.service';
import { AuditService } from './audit.service';

@Module({
  imports: [RealtimeModule],
  controllers: [
    AdminStatsController,
    AdminUserController,
    AdminProjectController,
    AdminWorkspaceController,
    AdminBillingController,
    AdminAuditController,
    AdminAnalyticsController,
    AdminActivityController,
    AdminFeatureRequestController,
  ],
  providers: [
    AdminStatsService,
    AdminUserService,
    AdminUserRepo,
    AdminProjectService,
    AdminWorkspaceService,
    AdminBillingService,
    AdminAuditService,
    AdminAnalyticsService,
    AdminActivityService,
    AdminFeatureRequestService,
    AdminFeatureRequestRepo,
    AuditService,
    WorkspaceRepository,
  ],
  exports: [AuditService],
})
export class AdminModule {}
