import { Global, Module } from '@nestjs/common';
import { ActivityService } from './activity.service';

// Global so any feature service can inject ActivityService to record end-user events.
@Global()
@Module({
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
