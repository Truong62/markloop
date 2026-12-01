import { Controller, Get, Query } from '@nestjs/common';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuditListQueryDTO } from './admin.dto';

@Controller('admin/audit')
@Roles(ROLE_NAME.ADMIN)
export class AdminAuditController {
  constructor(private readonly adminAuditService: AdminAuditService) {}

  @Get()
  list(@Query() query: AdminAuditListQueryDTO) {
    return this.adminAuditService.list(query);
  }
}
