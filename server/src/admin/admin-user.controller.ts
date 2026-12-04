import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActor } from './admin-actor.decorator';
import { AdminUserService } from './admin-user.service';
import { ADMIN_THROTTLE } from './admin.constants';
import { AdminUpdateUserDTO, AdminUserListQueryDTO } from './admin.dto';

@Throttle(ADMIN_THROTTLE)
@Controller('admin/users')
@Roles(ROLE_NAME.ADMIN)
export class AdminUserController {
  constructor(private readonly adminUserService: AdminUserService) {}

  @Get()
  list(@Query() query: AdminUserListQueryDTO) {
    return this.adminUserService.list(query);
  }

  @Get(':id')
  getDetail(@Param('id') id: string) {
    return this.adminUserService.getDetail(id);
  }

  @Patch(':id')
  update(@AdminActor() actor: AdminActor, @Param('id') id: string, @Body() body: AdminUpdateUserDTO) {
    return this.adminUserService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminUserService.remove(actor, id);
  }

  @Post(':id/impersonate')
  impersonate(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminUserService.impersonate(actor, id);
  }
}
