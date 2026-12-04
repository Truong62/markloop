import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export const WorkspaceNotFoundException = new NotFoundException('Workspace not found');

export const WorkspaceForbiddenException = new ForbiddenException(
  'You do not have permission to perform this action on the workspace',
);

export const SlugAlreadyExistsException = new UnprocessableEntityException([
  { message: 'Slug is already in use', path: 'slug' },
]);

export const MemberAlreadyExistsException = new UnprocessableEntityException([
  { message: 'User is already a member of the workspace', path: 'email' },
]);

export const CannotModifyOwnerException = new UnprocessableEntityException([
  { message: 'Cannot change or remove the workspace owner role', path: 'role' },
]);

export const WorkspaceMemberNotFoundException = new NotFoundException('Member not found');

export const NewOwnerNotMemberException = new NotFoundException(
  'New owner must be an existing member of the workspace',
);

export const AlreadyWorkspaceOwnerException = new UnprocessableEntityException([
  { message: 'User is already the workspace owner', path: 'newOwnerUserId' },
]);

export const OwnerCannotLeaveWorkspaceException = new ForbiddenException(
  'The workspace owner cannot leave — transfer ownership first',
);

export const EmailInvitePendingException = new UnprocessableEntityException([
  { message: 'There is already a pending invite for this email', path: 'email' },
]);
