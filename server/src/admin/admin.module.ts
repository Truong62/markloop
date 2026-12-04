import { Module } from '@nestjs/common';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { WorkspaceRepository } from 'src/workspace/workspace.repo';
import { AdminActivityController } from './admin-activity.controller';
import { AdminActivityRepo } from './admin-activity.repo';
import { AdminActivityService } from './admin-activity.service';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsRepo } from './admin-analytics.repo';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditRepo } from './admin-audit.repo';
import { AdminAuditService } from './admin-audit.service';
import { AdminBillingController } from './admin-billing.controller';
import { AdminBillingRepo } from './admin-billing.repo';
import { AdminBillingService } from './admin-billing.service';
import { AdminFeatureRequestController } from './admin-feature-request.controller';
import { AdminFeatureRequestRepo } from './admin-feature-request.repo';
import { AdminFeatureRequestService } from './admin-feature-request.service';
import { AdminProjectController } from './admin-project.controller';
import { AdminProjectRepo } from './admin-project.repo';
import { AdminProjectService } from './admin-project.service';
import { AdminStatsController } from './admin-stats.controller';
import { AdminStatsRepo } from './admin-stats.repo';
import { AdminStatsService } from './admin-stats.service';
import { AdminUserController } from './admin-user.controller';
import { AdminUserRepo } from './admin-user.repo';
import { AdminUserService } from './admin-user.service';
import { AdminWorkspaceController } from './admin-workspace.controller';
import { AdminWorkspaceRepo } from './admin-workspace.repo';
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
    AdminStatsRepo,
    AdminUserService,
    AdminUserRepo,
    AdminProjectService,
    AdminProjectRepo,
    AdminWorkspaceService,
    AdminWorkspaceRepo,
    AdminBillingService,
    AdminBillingRepo,
    AdminAuditService,
    AdminAuditRepo,
    AdminAnalyticsService,
    AdminAnalyticsRepo,
    AdminActivityService,
    AdminActivityRepo,
    AdminFeatureRequestService,
    AdminFeatureRequestRepo,
    AuditService,
    WorkspaceRepository,
  ],
})
export class AdminModule {}
