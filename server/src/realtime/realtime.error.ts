import { ServiceUnavailableException } from '@nestjs/common';

export const RealtimeNotConfiguredException = new ServiceUnavailableException('Realtime is not configured');
