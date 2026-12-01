import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AdminActor } from 'src/shared/decorators/adminActor.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminFeatureRequestService } from './admin-feature-request.service';
import {
  AdminCreateFeatureRequestDTO,
  AdminFeatureRequestListQueryDTO,
  AdminUpdateFeatureRequestDTO,
} from './admin.dto';
import type { AdminActor as AdminActorType } from './audit.service';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin/feature-requests')
@Roles(ROLE_NAME.ADMIN)
export class AdminFeatureRequestController {
  constructor(private readonly adminFeatureRequestService: AdminFeatureRequestService) {}

  @Get()
  list(@Query() query: AdminFeatureRequestListQueryDTO) {
    return this.adminFeatureRequestService.list(query);
  }

  @Post()
  create(@AdminActor() actor: AdminActorType, @Body() body: AdminCreateFeatureRequestDTO) {
    return this.adminFeatureRequestService.create(actor, body);
  }

  @Patch(':id')
  update(
    @AdminActor() actor: AdminActorType,
    @Param('id') id: string,
    @Body() body: AdminUpdateFeatureRequestDTO,
  ) {
    return this.adminFeatureRequestService.update(actor, id, body);
  }

  @Delete(':id')
  remove(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminFeatureRequestService.remove(actor, id);
  }
}
