import { config } from 'dotenv';
config();

import { randomUUID } from 'crypto';
import { type BillingContext, PlanService } from 'src/billing/plan.service';
import { PinRepository } from 'src/pin/pin.repo';
import { PrismaService } from 'src/prisma/prisma.service';
import { AiStatus } from 'src/shared/constants/pin.constants';
import { BillingEntityType, PlanTier, SubscriptionStatus } from 'src/shared/constants/plan.constants';
import { VersionRepository } from 'src/version/version.repo';

// Real-DB integration test for the atomic-apply transaction (commitApply): version row + ai_fixes increment
// commit together or roll back together. Hits the local `sarus` Postgres, so it is OPT-IN — run with
// RUN_DB_TESTS=1 (kept out of the default `jest` run, which must not depend on a database).
const RUN = process.env.RUN_DB_TESTS === '1';
const dbDescribe = RUN ? describe : describe.skip;

dbDescribe('atomic apply — version + usage in one transaction', () => {
  const configStub = { get: (key: string) => process.env[key] } as unknown as ConstructorParameters<
    typeof PrismaService
  >[0];
  const prisma = new PrismaService(configStub);
  const planService = new PlanService(prisma);
  const versionRepo = new VersionRepository(prisma);
  const pinRepo = new PinRepository(prisma);

  const entityId = `test-atomicity-${randomUUID()}`;
  const period = PlanService.currentPeriod();
  // increment() only reads entityType + entityId + metric + period, so a synthetic context is enough.
  const billing: BillingContext = {
    entityType: BillingEntityType.USER,
    entityId,
    tier: PlanTier.FREE,
    plan: {} as BillingContext['plan'],
    status: SubscriptionStatus.ACTIVE,
    seats: 1,
  };
  const counterWhere = {
    entityType_entityId_metric_period: {
      entityType: BillingEntityType.USER,
      entityId,
      metric: 'ai_fixes',
      period,
    },
  };

  let projectId: string;

  beforeAll(async () => {
    await prisma.$connect();
    const project = await prisma.project.create({
      data: {
        slug: `atomicity-${randomUUID()}`,
        name: 'atomicity test',
        sourceType: 'HTML',
        prototypeUrl: 'http://example.test/none.html',
      },
    });
    projectId = project.id;
  });

  afterAll(async () => {
    await prisma.version.deleteMany({ where: { projectId } });
    await prisma.usageCounter.deleteMany({ where: { entityType: BillingEntityType.USER, entityId } });
    await prisma.project.delete({ where: { id: projectId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('rolls back the version row AND the usage increment when the apply fails mid-transaction', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await versionRepo.createNextTx(tx, {
          projectId,
          name: 'rollback',
          htmlUrl: 'http://example.test/rollback.html',
        });
        await planService.increment(billing, 'ai_fixes', 1, tx);
        throw new Error('injected failure after version creation');
      }),
    ).rejects.toThrow('injected failure');

    // No orphan version row, and usage was NOT metered.
    expect(await prisma.version.count({ where: { projectId } })).toBe(0);
    expect(await prisma.usageCounter.findUnique({ where: counterWhere })).toBeNull();
  });

  it('commits the version row AND the usage increment together on success', async () => {
    const version = await prisma.$transaction(async (tx) => {
      const v = await versionRepo.createNextTx(tx, {
        projectId,
        name: 'commit',
        htmlUrl: 'http://example.test/commit.html',
      });
      await planService.increment(billing, 'ai_fixes', 1, tx);
      return v;
    });

    expect(version.n).toBe(1);
    expect(await prisma.version.count({ where: { projectId } })).toBe(1);
    const counter = await prisma.usageCounter.findUnique({ where: counterWhere });
    expect(Number(counter?.count)).toBe(1);
  });

  it('resets the attempt budget when a human re-queues an exhausted pin (queueForAgent)', async () => {
    // A pin that already used up MAX_AI_ATTEMPTS and was auto-FAILED.
    const pin = await prisma.pin.create({
      data: { projectId, text: 'exhausted pin', status: 'OPEN', aiStatus: AiStatus.FAILED, aiAttempts: 3 },
    });

    // Human "Try again" / @tag → fresh budget.
    const requeued = await pinRepo.queueForAgent(pin.id, randomUUID());
    expect(requeued.aiStatus).toBe(AiStatus.QUEUED);
    expect(requeued.aiAttempts).toBe(0);

    // Next pickup must now SUCCEED (not instantly re-FAIL).
    const started = await pinRepo.beginAiAttempt(pin.id, 3, 'exhausted');
    expect(started.exhausted).toBe(false);
    expect(started.claimed).toBe(true);
    expect(started.pin?.aiStatus).toBe(AiStatus.WORKING);
    expect(started.pin?.aiAttempts).toBe(1);

    await prisma.pin.delete({ where: { id: pin.id } });
  });

  it('caps concurrent attempts: 3 parallel pickups at attempts=2 never push aiAttempts past 3 (finding #2)', async () => {
    const MAX = 3;
    // One attempt left before the cap (attempts=2, next pickup makes it 3 — the last allowed).
    const pin = await prisma.pin.create({
      data: { projectId, text: 'racing pin', status: 'OPEN', aiStatus: AiStatus.QUEUED, aiAttempts: 2 },
    });

    const results = await Promise.all([
      pinRepo.beginAiAttempt(pin.id, MAX, 'exhausted'),
      pinRepo.beginAiAttempt(pin.id, MAX, 'exhausted'),
      pinRepo.beginAiAttempt(pin.id, MAX, 'exhausted'),
    ]);

    // Exactly ONE pickup claims the attempt; the counter lands at 3 and never exceeds it. The losers skip
    // gracefully (claimed:false, NOT exhausted) and must never clobber the winner's WORKING with FAILED.
    expect(results.filter((r) => r.claimed).length).toBe(1);
    expect(results.filter((r) => !r.claimed && !r.exhausted).length).toBe(2);
    const after = await prisma.pin.findUnique({
      where: { id: pin.id },
      select: { aiAttempts: true, aiStatus: true },
    });
    expect(after?.aiAttempts).toBe(MAX);
    expect(after?.aiStatus).toBe(AiStatus.WORKING);

    await prisma.pin.delete({ where: { id: pin.id } });
  });
});
