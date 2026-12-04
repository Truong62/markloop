import { Controller, Get } from '@nestjs/common';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminStatsService } from './admin-stats.service';

@Controller('admin')
@Roles(ROLE_NAME.ADMIN)
export class AdminStatsController {
  constructor(private readonly adminStatsService: AdminStatsService) {}

  @Get('stats')
  getStats() {
    return this.adminStatsService.getStats();
  }

  @Get('presence')
  getPresence() {
    return this.adminStatsService.getPresence();
  }
}
