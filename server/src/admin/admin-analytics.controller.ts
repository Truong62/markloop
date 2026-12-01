import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminAnalyticsQueryDTO } from './admin.dto';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin/analytics')
@Roles(ROLE_NAME.ADMIN)
export class AdminAnalyticsController {
  constructor(private readonly adminAnalyticsService: AdminAnalyticsService) {}

  @Get('revenue')
  revenue(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.revenue(query);
  }

  @Get('users')
  users(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.users(query);
  }

  @Get('engagement')
  engagement(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.engagement(query);
  }

  @Get('onboarding')
  onboarding(@Query() query: AdminAnalyticsQueryDTO) {
    return this.adminAnalyticsService.onboarding(query);
  }
}
