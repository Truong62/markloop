import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { MessageResDTO } from 'src/auth/auth.dto';
import { AcceptInviteBodyDTO, AcceptInviteResDTO } from 'src/invite/invite.dto';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import {
  CreateLinkBodyDTO,
  CreateWorkspaceBodyDTO,
  InviteMemberBodyDTO,
  InviteMemberResDTO,
  PendingInvitesResDTO,
  TransferOwnershipBodyDTO,
  UpdateMemberRoleBodyDTO,
  UpdateWorkspaceBodyDTO,
  WorkspaceLinkResDTO,
  WorkspaceListQueryDTO,
  WorkspaceListResDTO,
  WorkspaceMemberResDTO,
  WorkspaceResDTO,
} from './workspace.dto';
import { WorkspaceService } from './workspace.service';

@Controller('workspaces')
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get()
  @ZodSerializerDto(WorkspaceListResDTO)
  list(@ActiveUser('userId') userId: string, @Query() query: WorkspaceListQueryDTO) {
    return this.workspaceService.list(userId, query);
  }

  @Get(':id')
  @ZodSerializerDto(WorkspaceResDTO)
  getById(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.workspaceService.getById(id, userId);
  }

  @Post()
  @ZodSerializerDto(WorkspaceResDTO)
  create(@Body() body: CreateWorkspaceBodyDTO, @ActiveUser('userId') userId: string) {
    return this.workspaceService.create(body, userId);
  }

  @Patch(':id')
  @ZodSerializerDto(WorkspaceResDTO)
  update(
    @Param('id') id: string,
    @Body() body: UpdateWorkspaceBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.workspaceService.update(id, body, userId);
  }

  @Delete(':id')
  @ZodSerializerDto(MessageResDTO)
  delete(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.workspaceService.delete(id, userId);
  }

  @Post(':id/members')
  @ZodSerializerDto(InviteMemberResDTO)
  inviteMember(
    @Param('id') id: string,
    @Body() body: InviteMemberBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.workspaceService.inviteMember(id, body, userId);
  }

  @Post(':id/link')
  @ZodSerializerDto(WorkspaceLinkResDTO)
  createLink(@Param('id') id: string, @Body() body: CreateLinkBodyDTO, @ActiveUser('userId') userId: string) {
    return this.workspaceService.getOrCreateWorkspaceLink(id, body, userId);
  }

  @Get(':id/invites')
  @ZodSerializerDto(PendingInvitesResDTO)
  pendingInvites(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.workspaceService.listPendingInvites(id, userId);
  }

  @Post('invites/accept')
  @ZodSerializerDto(AcceptInviteResDTO)
  acceptInvite(@Body() body: AcceptInviteBodyDTO, @ActiveUser('userId') userId: string) {
    return this.workspaceService.acceptInvite(body.token, userId);
  }

  @Patch(':id/members/:memberUserId')
  @ZodSerializerDto(WorkspaceMemberResDTO)
  updateMemberRole(
    @Param('id') id: string,
    @Param('memberUserId') memberUserId: string,
    @Body() body: UpdateMemberRoleBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.workspaceService.updateMemberRole(id, memberUserId, body, userId);
  }

  @Post(':id/transfer-ownership')
  @ZodSerializerDto(WorkspaceResDTO)
  transferOwnership(
    @Param('id') id: string,
    @Body() body: TransferOwnershipBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.workspaceService.transferOwnership(id, body, userId);
  }

  // Must precede the :memberUserId route so "me" is not captured as a user id.
  @Delete(':id/members/me')
  @ZodSerializerDto(MessageResDTO)
  leave(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.workspaceService.leave(id, userId);
  }

  @Delete(':id/members/:memberUserId')
  @ZodSerializerDto(MessageResDTO)
  removeMember(
    @Param('id') id: string,
    @Param('memberUserId') memberUserId: string,
    @ActiveUser('userId') userId: string,
  ) {
    return this.workspaceService.removeMember(id, memberUserId, userId);
  }
}
