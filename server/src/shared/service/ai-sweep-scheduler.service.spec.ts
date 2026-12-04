import { ConflictException, CreateScheduleCommand, SchedulerClient } from '@aws-sdk/client-scheduler';
import { Logger } from '@nestjs/common';
import envConfig from '../config';
import { AiSweepScheduler } from './ai-sweep-scheduler.service';

const SCHEDULER_ENV = {
  AI_SWEEP_SCHEDULER_ROLE_ARN: 'arn:aws:iam::123456789012:role/scheduler',
  AI_SWEEP_TARGET_ARN: 'arn:aws:lambda:ap-southeast-1:123456789012:function:api',
  CRON_SECRET: 'cron-secret',
};
const NOW = new Date('2026-12-04T10:00:30.000Z');
const DELAY_MS = 16 * 60 * 1000;

describe('AiSweepScheduler', () => {
  const originalEnv = { ...envConfig };
  let send: jest.SpyInstance;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
    Object.assign(envConfig, SCHEDULER_ENV);
    send = jest.spyOn(SchedulerClient.prototype, 'send').mockResolvedValue({} as never);
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    Object.assign(envConfig, originalEnv);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('creates a one-time self-deleting schedule named after the run minute', async () => {
    await new AiSweepScheduler().scheduleSweep(DELAY_MS);

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.any(CreateScheduleCommand));
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          Name: `ai-sweep-${Math.floor((NOW.getTime() + DELAY_MS) / 60_000)}`,
          GroupName: 'markloop-ai-sweep',
          ScheduleExpression: 'at(2026-12-04T10:16:30)',
          ScheduleExpressionTimezone: 'UTC',
          FlexibleTimeWindow: { Mode: 'OFF' },
          ActionAfterCompletion: 'DELETE',
          Target: {
            Arn: SCHEDULER_ENV.AI_SWEEP_TARGET_ARN,
            RoleArn: SCHEDULER_ENV.AI_SWEEP_SCHEDULER_ROLE_ARN,
            Input: JSON.stringify({ job: 'ai-sweep', secret: SCHEDULER_ENV.CRON_SECRET }),
            RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 3600 },
          },
        },
      }),
    );
  });

  it.each(Object.keys(SCHEDULER_ENV))('is a no-op when %s is missing', async (missingKey) => {
    Object.assign(envConfig, { [missingKey]: undefined });

    await new AiSweepScheduler().scheduleSweep(DELAY_MS);

    expect(send).not.toHaveBeenCalled();
  });

  it('ignores a conflict for a minute that is already scheduled', async () => {
    send.mockRejectedValue(
      new ConflictException({ message: 'exists', Message: 'Schedule already exists', $metadata: {} }),
    );

    await expect(new AiSweepScheduler().scheduleSweep(DELAY_MS)).resolves.toBeUndefined();

    expect(logError).not.toHaveBeenCalled();
  });

  it('logs and swallows any other scheduler error', async () => {
    send.mockRejectedValue(new Error('AccessDenied'));

    await expect(new AiSweepScheduler().scheduleSweep(DELAY_MS)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining('AccessDenied'));
  });
});
