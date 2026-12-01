import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AdminActor } from 'src/shared/decorators/adminActor.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminWorkspaceService } from './admin-workspace.service';
import { AdminTransferWorkspaceOwnershipDTO, AdminWorkspaceListQueryDTO } from './admin.dto';
import type { AdminActor as AdminActorType } from './audit.service';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin/workspaces')
@Roles(ROLE_NAME.ADMIN)
export class AdminWorkspaceController {
  constructor(private readonly adminWorkspaceService: AdminWorkspaceService) {}

  @Get()
  list(@Query() query: AdminWorkspaceListQueryDTO) {
    return this.adminWorkspaceService.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.adminWorkspaceService.detail(id);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminWorkspaceService.remove(actor, id);
  }

  @Post(':id/transfer-ownership')
  transferOwnership(
    @AdminActor() actor: AdminActorType,
    @Param('id') id: string,
    @Body() body: AdminTransferWorkspaceOwnershipDTO,
  ) {
    return this.adminWorkspaceService.transferOwnership(actor, id, body.newOwnerUserId);
  }
}
