import { Module } from '@nestjs/common';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { VersionController } from './version.controller';
import { VersionRepository } from './version.repo';
import { VersionService } from './version.service';

@Module({
  imports: [RealtimeModule], // emit prototype:updated when a version publishes live
  controllers: [VersionController],
  providers: [VersionService, VersionRepository],
})
export class VersionModule {}
