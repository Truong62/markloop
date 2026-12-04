import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ROLE_NAME } from 'src/shared/constants/role.constants';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { AdminActor } from './admin-actor.decorator';
import { AdminBillingService } from './admin-billing.service';
import { ADMIN_THROTTLE } from './admin.constants';
import {
  AdminCreateDiscountDTO,
  AdminFeaturePromoDTO,
  AdminSubscriptionListQueryDTO,
  AdminUpdatePlanDTO,
} from './admin.dto';

@Throttle(ADMIN_THROTTLE)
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
  updatePlan(@AdminActor() actor: AdminActor, @Param('id') id: string, @Body() body: AdminUpdatePlanDTO) {
    return this.adminBillingService.updatePlan(actor, id, body);
  }

  @Post('subscriptions/:id/cancel')
  cancelSubscription(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminBillingService.cancelSubscription(actor, id);
  }

  @Get('discounts')
  listDiscounts() {
    return this.adminBillingService.listDiscounts();
  }

  @Post('discounts')
  createDiscount(@AdminActor() actor: AdminActor, @Body() body: AdminCreateDiscountDTO) {
    return this.adminBillingService.createDiscount(actor, body);
  }

  @Delete('discounts/:id')
  deleteDiscount(@AdminActor() actor: AdminActor, @Param('id') id: string) {
    return this.adminBillingService.deleteDiscount(actor, id);
  }

  @Get('promo/featured')
  getFeaturedPromo() {
    return this.adminBillingService.getFeaturedPromo();
  }

  @Post('promo/featured')
  featurePromo(@AdminActor() actor: AdminActor, @Body() body: AdminFeaturePromoDTO) {
    return this.adminBillingService.featurePromo(actor, body);
  }

  @Delete('promo/featured')
  unfeaturePromo(@AdminActor() actor: AdminActor) {
    return this.adminBillingService.unfeaturePromo(actor);
  }
}
