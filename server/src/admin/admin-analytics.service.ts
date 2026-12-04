import { Injectable } from '@nestjs/common';
import { SubscriptionStatus } from 'generated/prisma/client';
import { InMemoryCacheService } from 'src/shared/service/in-memory-cache.service';
import { AdminAnalyticsRepo, type AnalyticsBucket } from './admin-analytics.repo';
import { summarizeMrr, summarizeOnboarding, summarizePlanChanges } from './admin-analytics.summary';
import { MS_PER_DAY } from './admin.constants';
import type { AdminAnalyticsQueryDTO } from './admin.dto';

const RANGE_CONFIG: Record<AdminAnalyticsQueryDTO['range'], { days: number; bucket: AnalyticsBucket }> = {
  '30d': { days: 30, bucket: 'day' },
  '90d': { days: 90, bucket: 'day' },
  '12m': { days: 365, bucket: 'month' },
};

type AnalyticsWindow = { since: Date; until: Date; bucket: AnalyticsBucket };

// Custom window buckets by month when the span is long, mirroring the 12m preset behaviour.
const CUSTOM_MONTH_BUCKET_THRESHOLD_DAYS = 120;

// Subscriptions that represent real recurring revenue (exclude PAST_DUE — it may not pay).
const REVENUE_STATUSES: SubscriptionStatus[] = [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING];

// Analytics run heavy date-bucketed aggregations; a few minutes of staleness is fine.
const ANALYTICS_TTL_MS = 5 * 60 * 1000;

const ANALYTICS_CACHE_KEY_PREFIX = 'admin:analytics';

const MONTHS_PER_YEAR = 12;

@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly adminAnalyticsRepo: AdminAnalyticsRepo,
    private readonly cache: InMemoryCacheService,
  ) {}

  getRevenue(query: AdminAnalyticsQueryDTO) {
    return this.getCached('revenue', query, (window) => this.computeRevenue(window));
  }

  getUsers(query: AdminAnalyticsQueryDTO) {
    return this.getCached('users', query, async ({ since, until, bucket }) => ({
      signups: await this.adminAnalyticsRepo.countCreatedByBucket('users', since, until, bucket),
    }));
  }

  getEngagement(query: AdminAnalyticsQueryDTO) {
    return this.getCached('engagement', query, (window) => this.computeEngagement(window));
  }

  getOnboarding(query: AdminAnalyticsQueryDTO) {
    return this.getCached('onboarding', query, (window) => this.computeOnboarding(window));
  }

  private getCached<Result>(
    metric: string,
    query: AdminAnalyticsQueryDTO,
    compute: (window: AnalyticsWindow) => Promise<Result>,
  ): Promise<Result> {
    return this.cache.getOrSet(this.buildCacheKey(metric, query), ANALYTICS_TTL_MS, () =>
      compute(this.resolveWindow(query)),
    );
  }

  private buildCacheKey(metric: string, query: AdminAnalyticsQueryDTO): string {
    const customWindow =
      query.from && query.to ? `:${query.from.toISOString()}:${query.to.toISOString()}` : '';
    return `${ANALYTICS_CACHE_KEY_PREFIX}:${metric}:${query.range}${customWindow}`;
  }

  private resolveWindow(query: AdminAnalyticsQueryDTO): AnalyticsWindow {
    if (query.from && query.to) {
      const spanDays = (query.to.getTime() - query.from.getTime()) / MS_PER_DAY;
      return {
        since: query.from,
        until: query.to,
        bucket: spanDays > CUSTOM_MONTH_BUCKET_THRESHOLD_DAYS ? 'month' : 'day',
      };
    }
    const { days, bucket } = RANGE_CONFIG[query.range];
    return { since: this.startOfDayDaysAgo(days), until: new Date(), bucket };
  }

  private startOfDayDaysAgo(days: number): Date {
    const startOfDay = new Date(Date.now() - days * MS_PER_DAY);
    startOfDay.setHours(0, 0, 0, 0);
    return startOfDay;
  }

  private async computeRevenue({ since, until, bucket }: AnalyticsWindow) {
    const subscriptions = await this.adminAnalyticsRepo.findSubscriptionsByStatuses(REVENUE_STATUSES);
    const plans = await this.adminAnalyticsRepo.findPlanPrices();
    const { mrr, mrrByTier } = summarizeMrr(subscriptions, plans);

    const newSubscriptions = await this.adminAnalyticsRepo.countCreatedByBucket(
      'subscriptions',
      since,
      until,
      bucket,
    );
    const collectedRevenue = await this.adminAnalyticsRepo.sumPaidPaymentsByBucket(since, until, bucket);
    const planChangeEvents = await this.adminAnalyticsRepo.findPlanChangeEvents(since, until);

    return {
      mrr,
      arr: mrr * MONTHS_PER_YEAR,
      mrrByTier,
      payingSubscriptions: subscriptions.length,
      newSubscriptions,
      collectedRevenue,
      collectedTotal: collectedRevenue.reduce((sum, point) => sum + point.amount, 0),
      planChanges: summarizePlanChanges(planChangeEvents),
      estimated: true,
    };
  }

  private async computeEngagement({ since, until, bucket }: AnalyticsWindow) {
    const [pins, comments, versions] = await Promise.all([
      this.adminAnalyticsRepo.countCreatedByBucket('pins', since, until, bucket),
      this.adminAnalyticsRepo.countCreatedByBucket('pin_comments', since, until, bucket),
      this.adminAnalyticsRepo.countCreatedByBucket('versions', since, until, bucket),
    ]);
    return { pins, comments, versions };
  }

  private async computeOnboarding({ since, until }: AnalyticsWindow) {
    const users = await this.adminAnalyticsRepo.findOnboardingUsers(since, until);
    return summarizeOnboarding(users);
  }
}
