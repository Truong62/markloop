import { ForbiddenException } from '@nestjs/common';

export const InvalidCronSecretException = new ForbiddenException('Invalid cron secret');
