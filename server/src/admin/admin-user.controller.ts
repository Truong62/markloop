import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AdminActor } from 'src/shared/decorators/adminActor.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminUserService } from './admin-user.service';
import { AdminUpdateUserDTO, AdminUserListQueryDTO } from './admin.dto';
import type { AdminActor as AdminActorType } from './audit.service';

// Tighter throttle than the global default for the privileged admin surface.
@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin/users')
@Roles(ROLE_NAME.ADMIN)
export class AdminUserController {
  constructor(private readonly adminUserService: AdminUserService) {}

  @Get()
  list(@Query() query: AdminUserListQueryDTO) {
    return this.adminUserService.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.adminUserService.detail(id);
  }

  @Patch(':id')
  update(@AdminActor() actor: AdminActorType, @Param('id') id: string, @Body() body: AdminUpdateUserDTO) {
    return this.adminUserService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminUserService.remove(actor, id);
  }

  @Post(':id/impersonate')
  impersonate(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminUserService.impersonate(actor, id);
  }
}
