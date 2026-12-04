import {
  ActionAfterCompletion,
  ConflictException,
  CreateScheduleCommand,
  FlexibleTimeWindowMode,
  SchedulerClient,
} from '@aws-sdk/client-scheduler';
import { Injectable, Logger } from '@nestjs/common';
import envConfig from '../config';

export const AI_SWEEP_JOB = 'ai-sweep';
const AI_SWEEP_SCHEDULE_GROUP = 'markloop-ai-sweep';
const AI_SWEEP_SCHEDULE_NAME_PREFIX = 'ai-sweep-';
const SCHEDULE_TIMEZONE = 'UTC';
const MS_PER_MINUTE = 60 * 1000;
const ISO_SECONDS_LENGTH = 19;
const SWEEP_RETRY_POLICY = { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 60 * 60 };

@Injectable()
export class AiSweepScheduler {
  private readonly logger = new Logger(AiSweepScheduler.name);
  private readonly client = new SchedulerClient({ region: envConfig.AWS_REGION });

  async scheduleSweep(delayMs: number): Promise<void> {
    const {
      AI_SWEEP_SCHEDULER_ROLE_ARN: schedulerRoleArn,
      AI_SWEEP_TARGET_ARN: targetArn,
      CRON_SECRET: cronSecret,
    } = envConfig;
    if (!schedulerRoleArn || !targetArn || !cronSecret) return;

    const runAt = new Date(Date.now() + delayMs);
    const scheduleName = `${AI_SWEEP_SCHEDULE_NAME_PREFIX}${Math.floor(runAt.getTime() / MS_PER_MINUTE)}`;

    try {
      await this.client.send(
        new CreateScheduleCommand({
          Name: scheduleName,
          GroupName: AI_SWEEP_SCHEDULE_GROUP,
          ScheduleExpression: `at(${runAt.toISOString().slice(0, ISO_SECONDS_LENGTH)})`,
          ScheduleExpressionTimezone: SCHEDULE_TIMEZONE,
          FlexibleTimeWindow: { Mode: FlexibleTimeWindowMode.OFF },
          ActionAfterCompletion: ActionAfterCompletion.DELETE,
          Target: {
            Arn: targetArn,
            RoleArn: schedulerRoleArn,
            Input: JSON.stringify({ job: AI_SWEEP_JOB, secret: cronSecret }),
            RetryPolicy: SWEEP_RETRY_POLICY,
          },
        }),
      );
    } catch (error) {
      if (error instanceof ConflictException) return;
      this.logger.error(`Failed to schedule AI sweep ${scheduleName}: ${String(error)}`);
    }
  }
}
