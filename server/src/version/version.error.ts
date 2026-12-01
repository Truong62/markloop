import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export const VersionProjectNotFoundException = new NotFoundException('Project not found');

export const VersionNotFoundException = new NotFoundException('Version not found');

export const VersionForbiddenException = new ForbiddenException(
  'You do not have permission to manage versions on this project',
);

export const VersionNotInReviewException = new UnprocessableEntityException([
  { message: 'Only versions in REVIEW status can be approved or rejected', path: 'status' },
]);

export const VersionNotDraftException = new UnprocessableEntityException([
  { message: 'Only versions in DRAFT status can be submitted for review', path: 'status' },
]);

export const VersionNoSourceException = new UnprocessableEntityException([
  { message: 'This version has no HTML content to restore', path: 'versionId' },
]);

export const VersionNotApprovedException = new UnprocessableEntityException([
  { message: 'Only APPROVED versions can be restored', path: 'status' },
]);
