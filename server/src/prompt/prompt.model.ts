import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const BuildPromptBodySchema = z
  .object({
    pinIds: z.array(z.string()).default([]),
    commentIds: z.array(z.string()).optional(),
    pinTags: z.record(z.string(), z.array(z.string())).optional(),
  })
  .strict();

export class BuildPromptBodyDTO extends createZodDto(BuildPromptBodySchema) {}
export type BuildPromptBodyType = z.infer<typeof BuildPromptBodySchema>;
