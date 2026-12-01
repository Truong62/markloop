import z from 'zod';

export const AcceptInviteBodySchema = z
  .object({
    token: z.string().min(1),
  })
  .strict();

export const AcceptInviteResSchema = z.object({
  type: z.enum(['workspace', 'project']),
  workspaceId: z.string().uuid().nullable(),
  projectId: z.string().uuid().nullable(),
  slug: z.string().nullable(),
});

export type AcceptInviteBodyType = z.infer<typeof AcceptInviteBodySchema>;
