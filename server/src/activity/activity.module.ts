import { Global, Module } from '@nestjs/common';
import { ActivityRepository } from './activity.repo';
import { ActivityService } from './activity.service';

// Global so any feature service can inject ActivityService to record end-user events.
@Global()
@Module({
  providers: [ActivityService, ActivityRepository],
  exports: [ActivityService],
})
export class ActivityModule {}
