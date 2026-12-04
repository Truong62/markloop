import { Module } from '@nestjs/common';
import { ApiKeyModule } from 'src/apikey/apikey.module';
import { NotificationModule } from 'src/notification/notification.module';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { AiWatchdogService } from './ai-watchdog.service';
import { PinController } from './pin.controller';
import { PinRepository } from './pin.repo';
import { PinService } from './pin.service';

@Module({
  imports: [RealtimeModule, NotificationModule, ApiKeyModule],
  controllers: [PinController],
  providers: [PinService, PinRepository, AiWatchdogService],
  exports: [AiWatchdogService],
})
export class PinModule {}
