import { Injectable, Logger } from '@nestjs/common';
import { ActivityRepository, type ActivityContext } from './activity.repo';

export type { ActivityContext };

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly activityRepository: ActivityRepository) {}

  async log(userId: string, action: string, context: ActivityContext = {}): Promise<void> {
    try {
      await this.activityRepository.create(userId, action, context);
    } catch (error) {
      this.logger.debug(`Failed to record activity "${action}" for ${userId}: ${String(error)}`);
    }
  }

  isUserOnline(userId: string): Promise<boolean> {
    return this.activityRepository.hasActivitySince(userId, this.onlineWindowStart());
  }

  getOnlineUserIds(): Promise<string[]> {
    return this.activityRepository.findActiveUserIdsSince(this.onlineWindowStart());
  }

  private onlineWindowStart(): Date {
    return new Date(Date.now() - ONLINE_WINDOW_MS);
  }
}
