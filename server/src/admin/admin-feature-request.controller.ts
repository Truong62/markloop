import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActor } from './admin-actor.decorator';
import { AdminFeatureRequestService } from './admin-feature-request.service';
import { ADMIN_THROTTLE } from './admin.constants';
import {
  AdminCreateFeatureRequestDTO,
  AdminFeatureRequestListQueryDTO,
  AdminUpdateFeatureRequestDTO,
} from './admin.dto';

@Throttle(ADMIN_THROTTLE)
@Controller('admin/feature-requests')
@Roles(ROLE_NAME.ADMIN)
export class AdminFeatureRequestController {
  constructor(private readonly adminFeatureRequestService: AdminFeatureRequestService) {}

  @Get()
  list(@Query() query: AdminFeatureRequestListQueryDTO) {
    return this.adminFeatureRequestService.list(query);
  }

  @Post()
  create(@AdminActor() actor: AdminActor, @Body() body: AdminCreateFeatureRequestDTO) {
    return this.adminFeatureRequestService.create(actor, body);
  }

  @Patch(':id')
  update(
    @AdminActor() actor: AdminActor,
    @Param('id') id: string,
    @Body() body: AdminUpdateFeatureRequestDTO,
  ) {
    return this.adminFeatureRequestService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminFeatureRequestService.remove(actor, id);
  }
}
