import { Module } from '@nestjs/common';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { NotificationController } from './notification.controller';
import { NotificationRepository } from './notification.repo';
import { NotificationService } from './notification.service';

@Module({
  imports: [RealtimeModule],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationRepository],
  exports: [NotificationService],
})
export class NotificationModule {}
