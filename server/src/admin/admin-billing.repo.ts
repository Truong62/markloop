import { Injectable } from '@nestjs/common';
import type {
  FeaturedPromo,
  Plan,
  PlanTier,
  Prisma,
  Subscription,
  SubscriptionStatus,
} from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toSkipTake } from './admin-pagination';
import type { AdminFeaturePromoDTO, AdminSubscriptionListQueryDTO } from './admin.dto';

const subscriptionInclude = {
  user: { select: { name: true } },
  workspace: { select: { name: true } },
} satisfies Prisma.SubscriptionInclude;

export type AdminSubscriptionRow = Prisma.SubscriptionGetPayload<{ include: typeof subscriptionInclude }>;

@Injectable()
export class AdminBillingRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findSubscriptions(
    params: AdminSubscriptionListQueryDTO,
  ): Promise<{ rows: AdminSubscriptionRow[]; total: number }> {
    const where: Prisma.SubscriptionWhereInput = {
      ...(params.status ? { status: params.status as SubscriptionStatus } : {}),
      ...(params.tier ? { tier: params.tier as PlanTier } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.subscription.findMany({
        where,
        include: subscriptionInclude,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.subscription.count({ where }),
    ]);
    return { rows, total };
  }

  findSubscriptionById(id: string): Promise<Subscription | null> {
    return this.prismaService.subscription.findUnique({ where: { id } });
  }

  markSubscriptionCancelAtPeriodEnd(id: string): Promise<Subscription> {
    return this.prismaService.subscription.update({
      where: { id },
      data: { cancelAtPeriodEnd: true },
    });
  }

  findPlans(): Promise<Plan[]> {
    return this.prismaService.plan.findMany({ orderBy: { priceMonthly: 'asc' } });
  }

  findPlanById(id: string): Promise<Plan | null> {
    return this.prismaService.plan.findUnique({ where: { id } });
  }

  updatePlan(id: string, patch: Prisma.PlanUpdateInput): Promise<Plan> {
    return this.prismaService.plan.update({ where: { id }, data: patch });
  }

  deactivateFeaturedPromosOfDiscount(discountId: string): Promise<Prisma.BatchPayload> {
    return this.prismaService.featuredPromo.updateMany({
      where: { lemonDiscountId: discountId, isActive: true },
      data: { isActive: false },
    });
  }

  findActiveFeaturedPromo(): Promise<FeaturedPromo | null> {
    return this.prismaService.featuredPromo.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  replaceFeaturedPromo(data: AdminFeaturePromoDTO): Promise<FeaturedPromo> {
    return this.prismaService.$transaction(async (tx) => {
      await tx.featuredPromo.updateMany({ where: { isActive: true }, data: { isActive: false } });
      return tx.featuredPromo.create({ data: { ...data, isActive: true } });
    });
  }

  deactivateFeaturedPromos(): Promise<Prisma.BatchPayload> {
    return this.prismaService.featuredPromo.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });
  }
}
