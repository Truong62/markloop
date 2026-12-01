import { Injectable } from '@nestjs/common';
import { Prisma, SubscriptionStatus } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';

export type AnalyticsRange = '30d' | '90d' | '12m';

type Bucket = 'day' | 'month';

const RANGE_CONFIG: Record<AnalyticsRange, { days: number; bucket: Bucket }> = {
  '30d': { days: 30, bucket: 'day' },
  '90d': { days: 90, bucket: 'day' },
  '12m': { days: 365, bucket: 'month' },
};

export type AnalyticsQuery = { range: AnalyticsRange; from?: Date; to?: Date };
type Window = { since: Date; until: Date; bucket: Bucket };

// Custom window buckets by month when the span is long, mirroring the 12m preset behaviour.
const CUSTOM_MONTH_BUCKET_THRESHOLD_DAYS = 120;

// Subscriptions that represent real recurring revenue (exclude PAST_DUE — it may not pay).
const REVENUE_STATUSES: SubscriptionStatus[] = [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING];

// Analytics run heavy date-bucketed aggregations; a few minutes of staleness is fine.
const ANALYTICS_TTL_MS = 5 * 60 * 1000;

type CountRow = { bucket: Date; count: bigint };

@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly cache: InMemoryCacheService,
  ) {}

  private since(days: number): Date {
    // Start-of-day boundary keeps day buckets stable across a request.
    const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private resolveWindow(query: AnalyticsQuery): Window {
    if (query.from && query.to) {
      const spanDays = (query.to.getTime() - query.from.getTime()) / 86_400_000;
      return {
        since: query.from,
        until: query.to,
        bucket: spanDays > CUSTOM_MONTH_BUCKET_THRESHOLD_DAYS ? 'month' : 'day',
      };
    }
    const { days, bucket } = RANGE_CONFIG[query.range];
    return { since: this.since(days), until: new Date(), bucket };
  }

  private cacheKey(prefix: string, query: AnalyticsQuery): string {
    const custom = query.from && query.to ? `:${query.from.toISOString()}:${query.to.toISOString()}` : '';
    return `admin:analytics:${prefix}:${query.range}${custom}`;
  }

  revenue(query: AnalyticsQuery) {
    return this.cache.getOrSet(this.cacheKey('revenue', query), ANALYTICS_TTL_MS, () =>
      this.computeRevenue(this.resolveWindow(query)),
    );
  }

  users(query: AnalyticsQuery) {
    return this.cache.getOrSet(this.cacheKey('users', query), ANALYTICS_TTL_MS, () =>
      this.computeUsers(this.resolveWindow(query)),
    );
  }

  engagement(query: AnalyticsQuery) {
    return this.cache.getOrSet(this.cacheKey('engagement', query), ANALYTICS_TTL_MS, () =>
      this.computeEngagement(this.resolveWindow(query)),
    );
  }

  onboarding(query: AnalyticsQuery) {
    return this.cache.getOrSet(this.cacheKey('onboarding', query), ANALYTICS_TTL_MS, () =>
      this.computeOnboarding(this.resolveWindow(query)),
    );
  }

  // Current Monthly Recurring Revenue, in cents: sum of each paying subscription's plan price × seats.
  private async computeRevenue({ since, until, bucket }: Window) {
    const subs = await this.prismaService.subscription.findMany({
      where: { status: { in: REVENUE_STATUSES } },
      select: { tier: true, seats: true },
    });
    const plans = await this.prismaService.plan.findMany({
      select: { tier: true, priceMonthly: true },
    });
    const priceByTier = new Map(plans.map((p) => [p.tier, p.priceMonthly]));

    let mrr = 0;
    const mrrByTier: Record<string, number> = {};
    for (const sub of subs) {
      const price = (priceByTier.get(sub.tier) ?? 0) * sub.seats;
      mrr += price;
      mrrByTier[sub.tier] = (mrrByTier[sub.tier] ?? 0) + price;
    }

    // New paying subscriptions over time (kept as a secondary signal).
    const newSubs = await this.subscriptionsCreated(since, until, bucket);
    // Actually-collected revenue over time, summed from booked payments (renewals + prorated
    // upgrade charges are recorded here too — see BillingService.recordLemonInvoice).
    const collected = await this.collectedRevenue(since, until, bucket);
    // Who moved tier (Pro↔Max) in this window, and in which direction.
    const planChanges = await this.planChanges(since, until);

    return {
      mrr,
      arr: mrr * 12,
      mrrByTier,
      payingSubscriptions: subs.length,
      newSubscriptions: newSubs,
      collectedRevenue: collected.series,
      collectedTotal: collected.total,
      planChanges,
      // MRR/ARR are estimates from active subscriptions; collectedRevenue is real booked payments.
      estimated: true,
    };
  }

  // Sum of paid payments per bucket (and the grand total), in cents.
  private async collectedRevenue(
    since: Date,
    until: Date,
    bucket: Bucket,
  ): Promise<{ series: { date: string; amount: number }[]; total: number }> {
    const rows = await this.prismaService.$queryRaw<{ bucket: Date; amount: bigint }[]>(Prisma.sql`
      SELECT date_trunc(${bucket}, "createdAt") AS bucket, COALESCE(sum(amount), 0)::bigint AS amount
      FROM "payments"
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until} AND status = 'paid'
      GROUP BY bucket
      ORDER BY bucket ASC
    `);
    const series = rows.map((r) => ({ date: r.bucket.toISOString(), amount: Number(r.amount) }));
    const total = series.reduce((sum, r) => sum + r.amount, 0);
    return { series, total };
  }

  // Counts of BillingService's 'subscription.upgrade'/'subscription.downgrade' activity events in the window,
  // broken down by destination tier — "how many users upgraded to Pro / to Max".
  private async planChanges(
    since: Date,
    until: Date,
  ): Promise<{ upgrades: { tier: string; count: number }[]; downgrades: number }> {
    const rows = await this.prismaService.userActivityLog.findMany({
      where: {
        action: { in: ['subscription.upgrade', 'subscription.downgrade'] },
        createdAt: { gte: since, lte: until },
      },
      select: { action: true, metadata: true },
    });

    const upgradesByTier: Record<string, number> = {};
    let downgrades = 0;
    for (const row of rows) {
      if (row.action === 'subscription.downgrade') {
        downgrades++;
        continue;
      }
      const to = (row.metadata as Record<string, unknown> | null)?.to;
      if (typeof to === 'string') upgradesByTier[to] = (upgradesByTier[to] ?? 0) + 1;
    }

    return {
      upgrades: Object.entries(upgradesByTier)
        .map(([tier, count]) => ({ tier, count }))
        .sort((a, b) => b.count - a.count),
      downgrades,
    };
  }

  private async computeUsers({ since, until, bucket }: Window) {
    const signups = await this.usersCreated(since, until, bucket);
    return { signups };
  }

  private async computeEngagement({ since, until, bucket }: Window) {
    const [pins, comments, versions] = await Promise.all([
      this.countByBucket('pins', since, until, bucket),
      this.countByBucket('pin_comments', since, until, bucket),
      this.countByBucket('versions', since, until, bucket),
    ]);
    return { pins, comments, versions };
  }

  // Snapshot of who started the onboarding wizard: funnel by furthest step reached, completion
  // vs skip rate, and a breakdown of their answers (team size / role / goal / prototype tool) —
  // this is what tells us who's using the product and whether they finish onboarding.
  private async computeOnboarding({ since, until }: Window) {
    const users = await this.prismaService.user.findMany({
      where: { createdAt: { gte: since, lte: until }, onboarding: { not: Prisma.JsonNull } },
      select: { onboarding: true, onboardingCompletedAt: true },
    });

    const tally = (bag: Record<string, number>, key: unknown) => {
      if (typeof key === 'string') bag[key] = (bag[key] ?? 0) + 1;
    };

    let completed = 0;
    let skipped = 0;
    const stepReached: Record<number, number> = {};
    const teamSize: Record<string, number> = {};
    const roles: Record<string, number> = {};
    const goals: Record<string, number> = {};
    const tools: Record<string, number> = {};

    for (const user of users) {
      const onboarding = user.onboarding as Record<string, unknown> | null;
      if (!onboarding) continue;

      if (onboarding.skipped === true) skipped++;
      else if (user.onboardingCompletedAt) completed++;

      const step = onboarding.step;
      if (typeof step === 'number') stepReached[step] = (stepReached[step] ?? 0) + 1;

      tally(teamSize, onboarding.teamSize);
      const roleList =
        Array.isArray(onboarding.roles) && onboarding.roles.length ? onboarding.roles : [onboarding.role];
      roleList.forEach((r: unknown) => tally(roles, r));
      const goalList =
        Array.isArray(onboarding.goals) && onboarding.goals.length ? onboarding.goals : [onboarding.goal];
      goalList.forEach((g: unknown) => tally(goals, g));
      if (Array.isArray(onboarding.prototypeTools))
        onboarding.prototypeTools.forEach((tool: unknown) => tally(tools, tool));
    }

    const totalStarted = users.length;
    // Cumulative: how many users reached at least step N (their furthest recorded step).
    const funnel = [1, 2, 3, 4].map((step) => ({
      step,
      count: Object.entries(stepReached).reduce(
        (sum, [s, count]) => (Number(s) >= step ? sum + count : sum),
        0,
      ),
    }));

    const toEntries = (bag: Record<string, number>) =>
      Object.entries(bag)
        .map(([key, count]) => ({ key, count }))
        .sort((a, b) => b.count - a.count);

    return {
      totalStarted,
      completed,
      skipped,
      inProgress: totalStarted - completed - skipped,
      completionRate: totalStarted ? completed / totalStarted : 0,
      funnel,
      teamSize: toEntries(teamSize),
      roles: toEntries(roles),
      goals: toEntries(goals),
      tools: toEntries(tools),
    };
  }

  private async usersCreated(since: Date, until: Date, bucket: Bucket) {
    return this.countByBucket('users', since, until, bucket);
  }

  private async subscriptionsCreated(since: Date, until: Date, bucket: Bucket) {
    return this.countByBucket('subscriptions', since, until, bucket);
  }

  // Group row counts into day/month buckets. Table name is from a fixed whitelist (never user input).
  private async countByBucket(
    table: 'users' | 'pins' | 'pin_comments' | 'versions' | 'subscriptions',
    since: Date,
    until: Date,
    bucket: Bucket,
  ): Promise<{ date: string; count: number }[]> {
    const rows = await this.prismaService.$queryRaw<CountRow[]>(Prisma.sql`
      SELECT date_trunc(${bucket}, "createdAt") AS bucket, count(*)::bigint AS count
      FROM ${Prisma.raw(`"${table}"`)}
      WHERE "createdAt" >= ${since} AND "createdAt" <= ${until}
      GROUP BY bucket
      ORDER BY bucket ASC
    `);
    return rows.map((r) => ({ date: r.bucket.toISOString(), count: Number(r.count) }));
  }
}
