import { ForbiddenException } from '@nestjs/common';
import envConfig from 'src/shared/config';
import { InternalEventBodyDTO, InternalJob } from './internal-events.dto';
import { InternalEventsService } from './internal-events.service';

const CRON_SECRET = 'cron-secret';

describe('InternalEventsService', () => {
  const originalCronSecret = envConfig.CRON_SECRET;
  const cleanupService = { purgeExpiredRows: jest.fn(), purgeExpiredServerlessState: jest.fn() };
  const billingReconcileService = { reconcileExpiredSubscriptions: jest.fn() };
  const aiWatchdogService = { expireStalePins: jest.fn() };
  const jobMethods = [
    cleanupService.purgeExpiredRows,
    cleanupService.purgeExpiredServerlessState,
    billingReconcileService.reconcileExpiredSubscriptions,
    aiWatchdogService.expireStalePins,
  ];
  const service = new InternalEventsService(
    cleanupService as never,
    billingReconcileService as never,
    aiWatchdogService as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    envConfig.CRON_SECRET = CRON_SECRET;
  });

  afterAll(() => {
    envConfig.CRON_SECRET = originalCronSecret;
  });

  it('runs cleanup, serverless state purge and billing reconcile for daily-maintenance', async () => {
    await service.runJob(InternalJob.DAILY_MAINTENANCE, CRON_SECRET);

    expect(cleanupService.purgeExpiredRows).toHaveBeenCalledTimes(1);
    expect(cleanupService.purgeExpiredServerlessState).toHaveBeenCalledTimes(1);
    expect(billingReconcileService.reconcileExpiredSubscriptions).toHaveBeenCalledTimes(1);
    expect(aiWatchdogService.expireStalePins).not.toHaveBeenCalled();
  });

  it('runs only the stale pin sweep for ai-sweep', async () => {
    await service.runJob(InternalJob.AI_SWEEP, CRON_SECRET);

    expect(aiWatchdogService.expireStalePins).toHaveBeenCalledTimes(1);
    expect(cleanupService.purgeExpiredRows).not.toHaveBeenCalled();
    expect(billingReconcileService.reconcileExpiredSubscriptions).not.toHaveBeenCalled();
  });

  it.each([
    ['a wrong secret of the same length', 'cron-secreT'],
    ['a secret of a different length', 'cron'],
  ])('rejects %s with 403 and runs nothing', async (_label, secret) => {
    await expect(service.runJob(InternalJob.AI_SWEEP, secret)).rejects.toBeInstanceOf(ForbiddenException);

    for (const jobMethod of jobMethods) expect(jobMethod).not.toHaveBeenCalled();
  });

  it('rejects every request with 403 when CRON_SECRET is not configured', async () => {
    envConfig.CRON_SECRET = undefined;

    await expect(service.runJob(InternalJob.DAILY_MAINTENANCE, CRON_SECRET)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    for (const jobMethod of jobMethods) expect(jobMethod).not.toHaveBeenCalled();
  });
});

describe('InternalEventBodyDTO', () => {
  it('accepts the two known jobs', () => {
    for (const job of Object.values(InternalJob)) {
      expect(InternalEventBodyDTO.schema.safeParse({ job, secret: CRON_SECRET }).success).toBe(true);
    }
  });

  it.each([
    ['an unknown job', { job: 'drop-database', secret: CRON_SECRET }],
    ['a missing secret', { job: InternalJob.AI_SWEEP }],
    ['an empty secret', { job: InternalJob.AI_SWEEP, secret: '' }],
  ])('rejects %s', (_label, body) => {
    expect(InternalEventBodyDTO.schema.safeParse(body).success).toBe(false);
  });
});
