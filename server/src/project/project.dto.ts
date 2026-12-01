import { createZodDto } from 'nestjs-zod';
import {
  CreateProjectBodySchema,
  CreateProjectLinkBodySchema,
  InviteProjectMemberBodySchema,
  InviteProjectMemberResSchema,
  ProjectLinkResSchema,
  ProjectListQuerySchema,
  ProjectListResSchema,
  ProjectMemberSchema,
  ProjectPendingInvitesResSchema,
  ProjectSourceResSchema,
  ProjectWithRelationsSchema,
  UpdateProjectBodySchema,
  UpdateProjectMemberRoleBodySchema,
  ValidateSourceBodySchema,
  ValidateSourceResSchema,
} from './project.model';

export class CreateProjectBodyDTO extends createZodDto(CreateProjectBodySchema) {}
export class UpdateProjectBodyDTO extends createZodDto(UpdateProjectBodySchema) {}
export class ProjectResDTO extends createZodDto(ProjectWithRelationsSchema) {}
export class ProjectListQueryDTO extends createZodDto(ProjectListQuerySchema) {}
export class ProjectListResDTO extends createZodDto(ProjectListResSchema) {}
export class InviteProjectMemberBodyDTO extends createZodDto(InviteProjectMemberBodySchema) {}
export class UpdateProjectMemberRoleBodyDTO extends createZodDto(UpdateProjectMemberRoleBodySchema) {}
export class ProjectMemberResDTO extends createZodDto(ProjectMemberSchema) {}
export class InviteProjectMemberResDTO extends createZodDto(InviteProjectMemberResSchema) {}
export class CreateProjectLinkBodyDTO extends createZodDto(CreateProjectLinkBodySchema) {}
export class ProjectLinkResDTO extends createZodDto(ProjectLinkResSchema) {}
export class ProjectPendingInvitesResDTO extends createZodDto(ProjectPendingInvitesResSchema) {}
export class ProjectSourceResDTO extends createZodDto(ProjectSourceResSchema) {}
export class ValidateSourceBodyDTO extends createZodDto(ValidateSourceBodySchema) {}
export class ValidateSourceResDTO extends createZodDto(ValidateSourceResSchema) {}
