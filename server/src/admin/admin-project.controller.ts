import { Body, Controller, Delete, Get, Param, Patch, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AdminActor } from 'src/shared/decorators/adminActor.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminProjectService } from './admin-project.service';
import { AdminProjectListQueryDTO, AdminUpdateProjectDTO } from './admin.dto';
import type { AdminActor as AdminActorType } from './audit.service';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin/projects')
@Roles(ROLE_NAME.ADMIN)
export class AdminProjectController {
  constructor(private readonly adminProjectService: AdminProjectService) {}

  @Get()
  list(@Query() query: AdminProjectListQueryDTO) {
    return this.adminProjectService.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.adminProjectService.detail(id);
  }

  @Patch(':id')
  update(@AdminActor() actor: AdminActorType, @Param('id') id: string, @Body() body: AdminUpdateProjectDTO) {
    return this.adminProjectService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminProjectService.remove(actor, id);
  }
}
