import { createZodDto } from 'nestjs-zod';
import {
  AcceptInviteBodySchema,
  AcceptInviteResSchema,
  CreateLinkBodySchema,
  CreateWorkspaceBodySchema,
  InviteMemberBodySchema,
  InviteMemberResSchema,
  InviteSchema,
  PendingInvitesResSchema,
  TransferOwnershipBodySchema,
  UpdateMemberRoleBodySchema,
  UpdateWorkspaceBodySchema,
  WorkspaceLinkResSchema,
  WorkspaceListQuerySchema,
  WorkspaceListResSchema,
  WorkspaceMemberSchema,
  WorkspaceWithMembersSchema,
} from './workspace.model';

export class CreateWorkspaceBodyDTO extends createZodDto(CreateWorkspaceBodySchema) {}
export class UpdateWorkspaceBodyDTO extends createZodDto(UpdateWorkspaceBodySchema) {}
export class InviteMemberBodyDTO extends createZodDto(InviteMemberBodySchema) {}
export class UpdateMemberRoleBodyDTO extends createZodDto(UpdateMemberRoleBodySchema) {}
export class TransferOwnershipBodyDTO extends createZodDto(TransferOwnershipBodySchema) {}
export class CreateLinkBodyDTO extends createZodDto(CreateLinkBodySchema) {}
export class AcceptInviteBodyDTO extends createZodDto(AcceptInviteBodySchema) {}
export class AcceptInviteResDTO extends createZodDto(AcceptInviteResSchema) {}

export class WorkspaceResDTO extends createZodDto(WorkspaceWithMembersSchema) {}
export class WorkspaceListQueryDTO extends createZodDto(WorkspaceListQuerySchema) {}
export class WorkspaceListResDTO extends createZodDto(WorkspaceListResSchema) {}
export class WorkspaceMemberResDTO extends createZodDto(WorkspaceMemberSchema) {}
export class WorkspaceLinkResDTO extends createZodDto(WorkspaceLinkResSchema) {}
export class InviteResDTO extends createZodDto(InviteSchema) {}
export class InviteMemberResDTO extends createZodDto(InviteMemberResSchema) {}
export class PendingInvitesResDTO extends createZodDto(PendingInvitesResSchema) {}
