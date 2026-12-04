import { Body, Controller, Delete, Get, Param, Patch, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActor } from './admin-actor.decorator';
import { AdminProjectService } from './admin-project.service';
import { ADMIN_THROTTLE } from './admin.constants';
import { AdminProjectListQueryDTO, AdminUpdateProjectDTO } from './admin.dto';

@Throttle(ADMIN_THROTTLE)
@Controller('admin/projects')
@Roles(ROLE_NAME.ADMIN)
export class AdminProjectController {
  constructor(private readonly adminProjectService: AdminProjectService) {}

  @Get()
  list(@Query() query: AdminProjectListQueryDTO) {
    return this.adminProjectService.list(query);
  }

  @Get(':id')
  getDetail(@Param('id') id: string) {
    return this.adminProjectService.getDetail(id);
  }

  @Patch(':id')
  update(@AdminActor() actor: AdminActor, @Param('id') id: string, @Body() body: AdminUpdateProjectDTO) {
    return this.adminProjectService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminProjectService.remove(actor, id);
  }
}
