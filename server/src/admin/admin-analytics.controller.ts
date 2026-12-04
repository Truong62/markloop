import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminAnalyticsService } from './admin-analytics.service';
import { ADMIN_THROTTLE } from './admin.constants';
import { AdminAnalyticsQueryDTO } from './admin.dto';

@Throttle(ADMIN_THROTTLE)
@Controller('admin/analytics')
@Roles(ROLE_NAME.ADMIN)
export class AdminAnalyticsController {
  constructor(private readonly adminAnalyticsService: AdminAnalyticsService) {}

  @Get('revenue')
  getRevenue(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.getRevenue(query);
  }

  @Get('users')
  getUsers(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.getUsers(query);
  }

  @Get('engagement')
  getEngagement(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.getEngagement(query);
  }

  @Get('onboarding')
  getOnboarding(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.getOnboarding(query);
  }
}
