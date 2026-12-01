import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { OptionalAuth } from 'src/shared/decorators/optionalAuth.decorator';
import { CreateVersionBodyDTO, ReviewVersionBodyDTO, VersionListResDTO, VersionResDTO } from './version.dto';
import { VersionService } from './version.service';

@Controller()
export class VersionController {
  constructor(private readonly versionService: VersionService) {}

  @Get('projects/:projectId/versions')
  @OptionalAuth()
  @ZodSerializerDto(VersionListResDTO)
  list(@Param('projectId') projectId: string, @ActiveUser('userId') userId?: string) {
    return this.versionService.list(projectId, userId);
  }

  @Post('projects/:projectId/versions')
  @ZodSerializerDto(VersionResDTO)
  create(
    @Param('projectId') projectId: string,
    @Body() body: CreateVersionBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.versionService.create(projectId, body, userId);
  }

  @Post('versions/:id/submit')
  @ZodSerializerDto(VersionResDTO)
  submit(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.versionService.submitForReview(id, userId);
  }

  @Post('versions/:id/approve')
  @ZodSerializerDto(VersionResDTO)
  approve(@Param('id') id: string, @Body() body: ReviewVersionBodyDTO, @ActiveUser('userId') userId: string) {
    return this.versionService.approve(id, body, userId);
  }

  @Post('versions/:id/deny')
  @ZodSerializerDto(VersionResDTO)
  deny(@Param('id') id: string, @Body() body: ReviewVersionBodyDTO, @ActiveUser('userId') userId: string) {
    return this.versionService.deny(id, body, userId);
  }

  @Post('versions/:id/rollback')
  @ZodSerializerDto(VersionResDTO)
  rollback(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.versionService.rollback(id, userId);
  }
}
