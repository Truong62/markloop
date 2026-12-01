import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import z from 'zod';

export const ApiKeySchema = z.object({
  id: z.string().uuid(),
  prefix: z.string(),
  label: z.string().nullable(),
  scope: z.enum(ApiKeyScope),
  projectId: z.string().uuid().nullable(),
  // User's primary MCP gateway key (auto-created, one per user).
  isGateway: z.boolean(),
  // Cumulative usage (bytesProcessed coerced to number — < 2^53 at any realistic scale).
  toolCalls: z.number().int().nonnegative(),
  bytesProcessed: z.number().int().nonnegative(),
  lastUsedAt: z.date().nullable(),
  createdAt: z.date(),
});

export const ApiKeyListResSchema = z.object({
  data: z.array(ApiKeySchema),
});

export const ProjectAgentSchema = z.object({
  id: z.string().uuid(),
  label: z.string().nullable(),
  prefix: z.string(),
  lastUsedAt: z.date().nullable(),
  online: z.boolean(),
});

export const ProjectAgentListResSchema = z.object({
  data: z.array(ProjectAgentSchema),
});

export const ApiKeyCreatedResSchema = ApiKeySchema.extend({
  key: z.string(),
});

// GET /api-keys/gateway — user's gateway key (null if not yet created). Gateway is reveal-once, so no raw secret.
export const GatewayResSchema = z.object({
  gateway: ApiKeySchema.nullable(),
});

// POST /api-keys/gateway — ensure: return the secret ONLY when just created (created=true); already exists → key=null.
export const GatewayEnsureResSchema = ApiKeySchema.extend({
  key: z.string().nullable(),
  created: z.boolean(),
});

export const CreateApiKeyBodySchema = z
  .object({
    label: z.string().min(1).max(100).optional(),
    scope: z.enum([ApiKeyScope.PROJECT, ApiKeyScope.OWNER]),
    projectId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.scope === ApiKeyScope.PROJECT && !val.projectId) {
      ctx.addIssue({
        code: 'custom',
        path: ['projectId'],
        message: 'projectId is required when scope = PROJECT',
      });
    }
  });

export const AiPushVersionBodySchema = z
  .object({
    html: z.string().min(1),
    name: z.string().min(1).max(150).optional(),
  })
  .strict();

export type CreateApiKeyBodyType = z.infer<typeof CreateApiKeyBodySchema>;
export type AiPushVersionBodyType = z.infer<typeof AiPushVersionBodySchema>;
