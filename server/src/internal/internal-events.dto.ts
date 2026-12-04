import { createZodDto } from 'nestjs-zod';
import { AI_SWEEP_JOB } from 'src/shared/service/ai-sweep-scheduler.service';
import { z } from 'zod';

export const InternalJob = {
  DAILY_MAINTENANCE: 'daily-maintenance',
  AI_SWEEP: AI_SWEEP_JOB,
} as const;
export type InternalJob = (typeof InternalJob)[keyof typeof InternalJob];

const InternalEventBodySchema = z.object({
  job: z.enum([InternalJob.DAILY_MAINTENANCE, InternalJob.AI_SWEEP]),
  secret: z.string().min(1),
});
export class InternalEventBodyDTO extends createZodDto(InternalEventBodySchema) {}
