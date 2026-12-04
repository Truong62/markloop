import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActor } from './admin-actor.decorator';
import { AdminWorkspaceService } from './admin-workspace.service';
import { ADMIN_THROTTLE } from './admin.constants';
import { AdminTransferWorkspaceOwnershipDTO, AdminWorkspaceListQueryDTO } from './admin.dto';

@Throttle(ADMIN_THROTTLE)
@Controller('admin/workspaces')
@Roles(ROLE_NAME.ADMIN)
export class AdminWorkspaceController {
  constructor(private readonly adminWorkspaceService: AdminWorkspaceService) {}

  @Get()
  list(@Query() query: AdminWorkspaceListQueryDTO) {
    return this.adminWorkspaceService.list(query);
  }

  @Get(':id')
  getDetail(@Param('id') id: string) {
    return this.adminWorkspaceService.getDetail(id);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminWorkspaceService.remove(actor, id);
  }

  @Post(':id/transfer-ownership')
  transferOwnership(
    @AdminActor() actor: AdminActor,
    @Param('id') id: string,
    @Body() body: AdminTransferWorkspaceOwnershipDTO,
  ) {
    return this.adminWorkspaceService.transferOwnership(actor, id, body.newOwnerUserId);
  }
}
