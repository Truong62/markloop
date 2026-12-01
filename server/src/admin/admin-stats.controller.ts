import { Controller, Get } from '@nestjs/common';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminStatsService } from './admin-stats.service';

@Controller('admin')
@Roles(ROLE_NAME.ADMIN)
export class AdminStatsController {
  constructor(
    private readonly adminStatsService: AdminStatsService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  @Get('stats')
  getStats() {
    return this.adminStatsService.getStats();
  }

  @Get('presence')
  getPresence() {
    const userIds = this.realtimeGateway.getOnlineUserIds();
    return { online: userIds.length, userIds };
  }
}
