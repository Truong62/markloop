import { createZodDto } from 'nestjs-zod';
import { PlanTier } from 'src/shared/constants/plan.constants';
import { z } from 'zod';

export const CheckoutBodySchema = z.object({
  tier: z.enum([PlanTier.PRO, PlanTier.MAX]),
});
export class CheckoutBodyDTO extends createZodDto(CheckoutBodySchema) {}

export const PortalBodySchema = z.object({
  workspaceId: z.string().uuid().optional(),
});
export class PortalBodyDTO extends createZodDto(PortalBodySchema) {}

export const ChangePlanBodySchema = z.object({
  tier: z.enum([PlanTier.PRO, PlanTier.MAX]),
});
export class ChangePlanBodyDTO extends createZodDto(ChangePlanBodySchema) {}
