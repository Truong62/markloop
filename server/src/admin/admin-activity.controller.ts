import { Controller, Get, Param, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActivityService } from './admin-activity.service';
import { AdminActivityListQueryDTO } from './admin.dto';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin')
@Roles(ROLE_NAME.ADMIN)
export class AdminActivityController {
  constructor(private readonly adminActivityService: AdminActivityService) {}

  @Get('activity')
  list(@Query() query: AdminActivityListQueryDTO) {
    return this.adminActivityService.list(query);
  }

  @Get('users/:id/activity')
  forUser(@Param('id') id: string) {
    return this.adminActivityService.forUser(id);
  }
}
