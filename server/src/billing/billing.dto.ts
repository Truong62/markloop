import { createZodDto } from 'nestjs-zod';
import { PlanTier } from 'src/shared/constants/plan.constants';
import { z } from 'zod';

const PaidTierBodySchema = z.object({
  tier: z.enum([PlanTier.PRO, PlanTier.MAX]),
});
export class CheckoutBodyDTO extends createZodDto(PaidTierBodySchema) {}
export class ChangePlanBodyDTO extends createZodDto(PaidTierBodySchema) {}

const PortalBodySchema = z.object({
  workspaceId: z.string().uuid().optional(),
});
export class PortalBodyDTO extends createZodDto(PortalBodySchema) {}
