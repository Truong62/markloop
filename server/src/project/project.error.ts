import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export const ProjectNotFoundException = new NotFoundException('Project not found');

export const ProjectForbiddenException = new ForbiddenException(
  'You do not have permission to perform this action on the project',
);

export const ProjectSlugAlreadyExistsException = new UnprocessableEntityException([
  { message: 'Slug is already in use', path: 'slug' },
]);

export const WorkspaceNotAccessibleException = new UnprocessableEntityException([
  { message: 'Workspace does not exist or you are not a member', path: 'workspaceId' },
]);

export const WorkspaceEditorRoleRequiredException = new ForbiddenException(
  'You need the EDITOR or OWNER role in this workspace to create projects in it',
);

export const ProjectMemberUserNotFoundException = new UnprocessableEntityException([
  { message: 'No user found with this email', path: 'email' },
]);

export const ProjectMemberAlreadyExistsException = new UnprocessableEntityException([
  { message: 'User is already a member of the project', path: 'email' },
]);

export const ProjectMemberNotFoundException = new NotFoundException('Member not found');

export const CannotInviteOwnerException = new UnprocessableEntityException([
  { message: 'Cannot invite the project owner as a member', path: 'email' },
]);
