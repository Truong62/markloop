import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { AdminActor } from 'src/shared/decorators/adminActor.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminBillingService } from './admin-billing.service';
import {
  AdminCreateDiscountDTO,
  AdminFeaturePromoDTO,
  AdminSubscriptionListQueryDTO,
  AdminUpdatePlanDTO,
} from './admin.dto';
import type { AdminActor as AdminActorType } from './audit.service';

@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('admin')
@Roles(ROLE_NAME.ADMIN)
export class AdminBillingController {
  constructor(private readonly adminBillingService: AdminBillingService) {}

  @Get('subscriptions')
  listSubscriptions(@Query() query: AdminSubscriptionListQueryDTO) {
    return this.adminBillingService.listSubscriptions(query);
  }

  @Get('plans')
  listPlans() {
    return this.adminBillingService.listPlans();
  }

  @Patch('plans/:id')
  updatePlan(@AdminActor() actor: AdminActorType, @Param('id') id: string, @Body() body: AdminUpdatePlanDTO) {
    return this.adminBillingService.updatePlan(actor, id, body);
  }

  @Post('subscriptions/:id/cancel')
  cancelSubscription(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminBillingService.cancelSubscription(actor, id);
  }

  @Get('discounts')
  listDiscounts() {
    return this.adminBillingService.listDiscounts();
  }

  @Post('discounts')
  createDiscount(@AdminActor() actor: AdminActorType, @Body() body: AdminCreateDiscountDTO) {
    return this.adminBillingService.createDiscount(actor, body);
  }

  @Delete('discounts/:id')
  deleteDiscount(@AdminActor() actor: AdminActorType, @Param('id') id: string) {
    return this.adminBillingService.deleteDiscount(actor, id);
  }

  @Get('promo/featured')
  getFeaturedPromo() {
    return this.adminBillingService.getFeaturedPromo();
  }

  @Post('promo/featured')
  featurePromo(@AdminActor() actor: AdminActorType, @Body() body: AdminFeaturePromoDTO) {
    return this.adminBillingService.featurePromo(actor, body);
  }

  @Delete('promo/featured')
  unfeaturePromo(@AdminActor() actor: AdminActorType) {
    return this.adminBillingService.unfeaturePromo(actor);
  }
}
