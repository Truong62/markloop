import { Injectable } from '@nestjs/common';
import { Prisma, type PlanTier, type SubscriptionStatus } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type AnalyticsBucket = 'day' | 'month';

type BucketedTable = 'users' | 'pins' | 'pin_comments' | 'versions' | 'subscriptions';

type CountRow = { bucket: Date; count: bigint };

@Injectable()
export class AdminAnalyticsRepo {
  constructor(private readonly prismaService: PrismaService) {}

  findSubscriptionsByStatuses(statuses: SubscriptionStatus[]): Promise<{ tier: PlanTier; seats: number }[]> {
    return this.prismaService.subscription.findMany({
      where: { status: { in: statuses } },
      select: { tier: true, seats: true },
    });
  }

  findPlanPrices(): Promise<{ tier: PlanTier; priceMonthly: number }[]> {
    return this.prismaService.plan.findMany({
      select: { tier: true, priceMonthly: true },
    });
  }

  async sumPaidPaymentsByBucket(
    since: Date,
    until: Date,
    bucket: AnalyticsBucket,
  ): Promise<{ date: string; amount: number }[]> {
    const rows = await this.prismaService.$queryRaw<{ bucket: Date; amount: bigint }[]>(Prisma.sql`
      SELECT date_trunc(${bucket}, "createdAt") AS bucket, COALESCE(sum(amount), 0)::bigint AS amount
      FROM "payments"
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until} AND status = 'paid'
      GROUP BY bucket
      ORDER BY bucket ASC
    `);
    return rows.map((row) => ({ date: row.bucket.toISOString(), amount: Number(row.amount) }));
  }

  findPlanChangeEvents(
    since: Date,
    until: Date,
  ): Promise<{ action: string; metadata: Prisma.JsonValue | null }[]> {
    return this.prismaService.userActivityLog.findMany({
      where: {
        action: { in: ['subscription.upgrade', 'subscription.downgrade'] },
        createdAt: { gte: since, lte: until },
      },
      select: { action: true, metadata: true },
    });
  }

  findOnboardingUsers(
    since: Date,
    until: Date,
  ): Promise<{ onboarding: Prisma.JsonValue | null; onboardingCompletedAt: Date | null }[]> {
    return this.prismaService.user.findMany({
      where: { createdAt: { gte: since, lte: until }, onboarding: { not: Prisma.JsonNull } },
      select: { onboarding: true, onboardingCompletedAt: true },
    });
  }

  async countCreatedByBucket(
    table: BucketedTable,
    since: Date,
    until: Date,
    bucket: AnalyticsBucket,
  ): Promise<{ date: string; count: number }[]> {
    const rows = await this.prismaService.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${bucket}, "createdAt") AS bucket, count(*)::bigint AS count
      FROM ${Prisma.raw(`"${table}"`)}
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until}
      GROUP BY bucket
      ORDER BY bucket ASC
    `);
    return rows.map((row) => ({ date: row.bucket.toISOString(), count: Number(row.count) }));
  }
}
