import { Injectable } from '@nestjs/common';
import type {
  FeaturedPromo,
  Plan,
  Prisma,
  PromoClaim,
  Subscription,
  Workspace,
} from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { BillingEntityType, PlanTier, SubscriptionStatus } from 'src/shared/constants/plan.constants';

export type BillingProvider = 'stripe' | 'lemon';
export type PaymentStatus = 'paid' | 'failed' | 'refunded';

export interface UsageCounterKey {
  entityType: BillingEntityType;
  entityId: string;
  metric: string;
  period: string;
}

export interface PaymentRecord {
  provider: BillingProvider;
  externalId: string;
  entityType: BillingEntityType;
  entityId: string;
  tier: PlanTier | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  periodStart?: Date | null;
  periodEnd?: Date | null;
}

export interface SubscriptionSyncData {
  entityType: BillingEntityType;
  tier: PlanTier;
  status: SubscriptionStatus;
  seats: number;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

export type SubscriptionOwner = Pick<Subscription, 'entityType' | 'userId' | 'workspaceId' | 'tier'>;

@Injectable()
export class BillingRepository {
  constructor(private readonly prismaService: PrismaService) {}

  findPlansByTiers(tiers: PlanTier[]): Promise<Plan[]> {
    return this.prismaService.plan.findMany({
      where: { tier: { in: tiers } },
      orderBy: { priceMonthly: 'asc' },
    });
  }

  findPlanByTier(tier: PlanTier): Promise<Plan | null> {
    return this.prismaService.plan.findUnique({ where: { tier } });
  }

  findSubscriptionByEntity(entityType: BillingEntityType, entityId: string): Promise<Subscription | null> {
    return entityType === BillingEntityType.WORKSPACE
      ? this.prismaService.subscription.findUnique({ where: { workspaceId: entityId } })
      : this.prismaService.subscription.findUnique({ where: { userId: entityId } });
  }

  findSubscriptionByProviderId(providerSubscriptionId: string): Promise<Subscription | null> {
    return this.prismaService.subscription.findUnique({
      where: { stripeSubscriptionId: providerSubscriptionId },
    });
  }

  findSubscriptionOwnerByProviderId(providerSubscriptionId: string): Promise<SubscriptionOwner | null> {
    return this.prismaService.subscription.findFirst({
      where: { stripeSubscriptionId: providerSubscriptionId },
      select: { entityType: true, userId: true, workspaceId: true, tier: true },
    });
  }

  findOverduePaidSubscriptions(
    statuses: SubscriptionStatus[],
    periodEndBefore: Date,
  ): Promise<{ stripeSubscriptionId: string | null }[]> {
    return this.prismaService.subscription.findMany({
      where: {
        tier: { not: PlanTier.FREE },
        status: { in: statuses },
        currentPeriodEnd: { not: null, lt: periodEndBefore },
        stripeSubscriptionId: { not: null },
      },
      select: { stripeSubscriptionId: true },
    });
  }

  async updateUserSubscription(
    userId: string,
    data: { tier?: PlanTier; cancelAtPeriodEnd: boolean },
  ): Promise<void> {
    await this.prismaService.subscription.update({ where: { userId }, data });
  }

  async upsertEntitySubscription(entityId: string, data: SubscriptionSyncData): Promise<void> {
    const owner =
      data.entityType === BillingEntityType.WORKSPACE ? { workspaceId: entityId } : { userId: entityId };
    await this.prismaService.subscription.upsert({
      where: owner,
      create: { ...data, ...owner },
      update: data,
    });
  }

  async createPayment(payment: PaymentRecord): Promise<void> {
    await this.prismaService.payment.create({ data: payment });
  }

  async createWebhookEvent(eventId: string, provider: BillingProvider): Promise<void> {
    await this.prismaService.webhookEvent.create({ data: { id: eventId, provider } });
  }

  async findUsageCount(counter: UsageCounterKey): Promise<number> {
    const usageCounter = await this.prismaService.usageCounter.findUnique({
      where: { entityType_entityId_metric_period: counter },
    });
    return Number(usageCounter?.count ?? 0);
  }

  async incrementUsageCounter(
    counter: UsageCounterKey,
    by: number,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? this.prismaService).usageCounter.upsert({
      where: { entityType_entityId_metric_period: counter },
      create: { ...counter, count: BigInt(by) },
      update: { count: { increment: BigInt(by) } },
    });
  }

  findProjectOwnership(
    projectId: string,
  ): Promise<{ ownerId: string | null; workspaceId: string | null } | null> {
    return this.prismaService.project.findUnique({
      where: { id: projectId },
      select: { ownerId: true, workspaceId: true },
    });
  }

  countWorkspaceProjects(workspaceId: string): Promise<number> {
    return this.prismaService.project.count({ where: { workspaceId } });
  }

  countPersonalProjects(ownerId: string): Promise<number> {
    return this.prismaService.project.count({ where: { ownerId, workspaceId: null } });
  }

  countApiKeysByOwner(ownerId: string): Promise<number> {
    return this.prismaService.apiKey.count({ where: { ownerId } });
  }

  findApiKeyIdsNewestFirst(ownerId: string): Promise<{ id: string }[]> {
    return this.prismaService.apiKey.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
  }

  async deleteApiKeysByIds(ids: string[]): Promise<void> {
    await this.prismaService.apiKey.deleteMany({ where: { id: { in: ids } } });
  }

  findWorkspaceById(workspaceId: string): Promise<Workspace | null> {
    return this.prismaService.workspace.findUnique({ where: { id: workspaceId } });
  }

  findActivePromo(): Promise<FeaturedPromo | null> {
    return this.prismaService.featuredPromo.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  findPromoClaim(userId: string, promoId: string): Promise<PromoClaim | null> {
    return this.prismaService.promoClaim.findUnique({
      where: { userId_promoId: { userId, promoId } },
    });
  }

  async createPromoClaim(userId: string, promoId: string): Promise<void> {
    await this.prismaService.promoClaim.create({ data: { userId, promoId } });
  }

  async deactivatePromo(promoId: string): Promise<void> {
    await this.prismaService.featuredPromo.update({ where: { id: promoId }, data: { isActive: false } });
  }
}
