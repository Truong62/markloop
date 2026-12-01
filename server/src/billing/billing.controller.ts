import { BadRequestException, Body, Controller, Get, Headers, Post, Query, Req } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { isPublish } from 'src/shared/decorators/auth.decorator';
import { ChangePlanBodyDTO, CheckoutBodyDTO, PortalBodyDTO } from './billing.dto';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('plans')
  @isPublish()
  listPlans() {
    return this.billingService.listPlans();
  }

  @Get('subscription')
  getSubscription(@ActiveUser('userId') userId: string, @Query('workspaceId') workspaceId?: string) {
    return this.billingService.getSubscription(userId, workspaceId);
  }

  @Post('checkout')
  checkout(@Body() body: CheckoutBodyDTO, @ActiveUser('userId') userId: string) {
    return this.billingService.createCheckout(userId, body.tier);
  }

  @Post('portal')
  portal(@Body() body: PortalBodyDTO, @ActiveUser('userId') userId: string) {
    return this.billingService.createPortal(userId, body.workspaceId);
  }

  @Post('change-plan')
  changePlan(@Body() body: ChangePlanBodyDTO, @ActiveUser('userId') userId: string) {
    return this.billingService.changePlan(userId, body.tier);
  }

  @Post('cancel')
  cancel(@ActiveUser('userId') userId: string) {
    return this.billingService.cancelSubscription(userId);
  }

  @Post('resume')
  resume(@ActiveUser('userId') userId: string) {
    return this.billingService.resumeSubscription(userId);
  }

  @Get('promo')
  getPromo(@ActiveUser('userId') userId: string) {
    return this.billingService.getPromo(userId);
  }

  @Post('promo/claim')
  claimPromo(@ActiveUser('userId') userId: string) {
    return this.billingService.claimPromo(userId);
  }

  // Signature verification gates these; provider retry bursts must not be 429'd and dropped.
  @Post('webhook')
  @isPublish()
  @SkipThrottle()
  async webhook(@Req() req: Request, @Headers('stripe-signature') signature: string) {
    if (!signature) throw new BadRequestException('Missing stripe-signature header');
    const payload = req.body as Buffer;
    await this.billingService.handleWebhook(payload, signature);
    return { received: true };
  }

  @Post('webhook/lemon')
  @isPublish()
  @SkipThrottle()
  async lemonWebhook(@Req() req: Request, @Headers('x-signature') signature: string) {
    const payload = req.body as Buffer;
    const ok = await this.billingService.handleLemonWebhook(payload, signature);
    if (!ok) throw new BadRequestException('Invalid Lemon Squeezy signature');
    return { received: true };
  }
}
