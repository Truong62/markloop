import { ForbiddenException, NotFoundException } from '@nestjs/common';

export const PromptProjectNotFoundException = new NotFoundException('Project not found');

export const PromptForbiddenException = new ForbiddenException(
  'You do not have permission to view feedback for this project',
);
