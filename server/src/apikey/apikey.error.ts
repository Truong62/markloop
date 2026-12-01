import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';

export const ApiKeyProjectNotFoundException = new NotFoundException('Project not found');

export const ApiKeyForbiddenException = new ForbiddenException(
  'Only the project owner can create or revoke integration keys',
);

export const ApiKeyNotFoundException = new NotFoundException('API key not found');

export const InvalidApiKeyException = new UnauthorizedException('Invalid API key');
