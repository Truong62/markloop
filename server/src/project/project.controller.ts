import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { randomBytes } from 'crypto';
import type { Response } from 'express';
import { ZodSerializerDto } from 'nestjs-zod';
import { MessageResDTO } from 'src/auth/auth.dto';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { OptionalAuth } from 'src/shared/decorators/optionalAuth.decorator';
import { publicStorageOrigin } from 'src/storage/object-url';
import {
  CreateProjectBodyDTO,
  CreateProjectLinkBodyDTO,
  InviteProjectMemberBodyDTO,
  InviteProjectMemberResDTO,
  ProjectLinkResDTO,
  ProjectListQueryDTO,
  ProjectListResDTO,
  ProjectMemberResDTO,
  ProjectPendingInvitesResDTO,
  ProjectResDTO,
  ProjectSourceResDTO,
  UpdateProjectBodyDTO,
  UpdateProjectMemberRoleBodyDTO,
  ValidateSourceBodyDTO,
  ValidateSourceResDTO,
} from './project.dto';
import { ProjectService } from './project.service';

const NONCE_BYTES = 16;
const VALIDATE_SOURCE_THROTTLE = { default: { ttl: 60_000, limit: 10 } };

function buildPrototypeCsp(nonce: string, scriptsExecutable: boolean): string {
  const storageOrigin = publicStorageOrigin();
  const imgSrc = scriptsExecutable ? `${storageOrigin} data: blob:` : '* data: blob:';
  const fontSrc = scriptsExecutable ? `${storageOrigin} data:` : '* data:';
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline' https:",
    `img-src ${imgSrc}`,
    `font-src ${fontSrc}`,
    "connect-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
}

@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get('by-slug/:slug')
  @OptionalAuth()
  @ZodSerializerDto(ProjectResDTO)
  getBySlug(@Param('slug') slug: string, @ActiveUser('userId') userId?: string) {
    return this.projectService.getBySlug(slug, userId);
  }

  @Get(':id/prototype')
  @OptionalAuth({ allowQueryToken: true })
  async getPrototype(@Param('id') id: string, @Res() res: Response, @ActiveUser('userId') userId?: string) {
    const nonce = randomBytes(NONCE_BYTES).toString('base64');
    const { html, scriptsExecutable } = await this.projectService.getPrototypeHtml(id, userId, nonce);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', buildPrototypeCsp(nonce, scriptsExecutable));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.send(html);
  }

  @Get(':id/source')
  @ZodSerializerDto(ProjectSourceResDTO)
  getSource(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.projectService.getSource(id, userId);
  }

  @Get()
  @ZodSerializerDto(ProjectListResDTO)
  list(@ActiveUser('userId') userId: string, @Query() query: ProjectListQueryDTO) {
    return this.projectService.list(userId, query);
  }

  @Get(':id')
  @ZodSerializerDto(ProjectResDTO)
  getById(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.projectService.getById(id, userId);
  }

  @Post('validate-source')
  @HttpCode(HttpStatus.OK)
  @Throttle(VALIDATE_SOURCE_THROTTLE)
  @ZodSerializerDto(ValidateSourceResDTO)
  validateSource(@Body() body: ValidateSourceBodyDTO) {
    return this.projectService.validateSource(body.url);
  }

  @Post()
  @ZodSerializerDto(ProjectResDTO)
  create(@Body() body: CreateProjectBodyDTO, @ActiveUser('userId') userId: string) {
    return this.projectService.create(body, userId);
  }

  @Patch(':id')
  @ZodSerializerDto(ProjectResDTO)
  update(@Param('id') id: string, @Body() body: UpdateProjectBodyDTO, @ActiveUser('userId') userId: string) {
    return this.projectService.update(id, body, userId);
  }

  @Delete(':id')
  @ZodSerializerDto(MessageResDTO)
  delete(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.projectService.delete(id, userId);
  }

  @Post(':id/members')
  @ZodSerializerDto(InviteProjectMemberResDTO)
  inviteMember(
    @Param('id') id: string,
    @Body() body: InviteProjectMemberBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.projectService.inviteMember(id, body, userId);
  }

  @Post(':id/link')
  @ZodSerializerDto(ProjectLinkResDTO)
  createLink(
    @Param('id') id: string,
    @Body() body: CreateProjectLinkBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.projectService.getOrCreateProjectLink(id, body, userId);
  }

  @Get(':id/invites')
  @ZodSerializerDto(ProjectPendingInvitesResDTO)
  pendingInvites(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.projectService.listPendingInvites(id, userId);
  }

  @Patch(':id/members/:memberUserId')
  @ZodSerializerDto(ProjectMemberResDTO)
  updateMemberRole(
    @Param('id') id: string,
    @Param('memberUserId') memberUserId: string,
    @Body() body: UpdateProjectMemberRoleBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.projectService.updateMemberRole(id, memberUserId, body, userId);
  }

  @Delete(':id/members/:memberUserId')
  @ZodSerializerDto(MessageResDTO)
  removeMember(
    @Param('id') id: string,
    @Param('memberUserId') memberUserId: string,
    @ActiveUser('userId') userId: string,
  ) {
    return this.projectService.removeMember(id, memberUserId, userId);
  }
}
