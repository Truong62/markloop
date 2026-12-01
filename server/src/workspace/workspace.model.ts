import { WorkspaceRole } from 'src/shared/constants/workspace.constants';
import { PublicUserSchema as MemberUserSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const WorkspaceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(100),
  description: z.string().nullable(),
  ownerId: z.string().uuid(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const WorkspaceMemberSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  role: z.enum(WorkspaceRole),
  createdAt: z.date(),
  user: MemberUserSchema,
});

export const WorkspaceWithMembersSchema = WorkspaceSchema.extend({
  members: z.array(WorkspaceMemberSchema),
  projectCount: z.number().int().nonnegative(),
  projects: z
    .array(
      z.object({
        id: z.string().uuid(),
        slug: z.string(),
        name: z.string(),
        thumbnail: z.string().nullable(),
      }),
    )
    .optional(),
});

export const WorkspaceListSortSchema = z.enum(['recent', 'name']);

export const WorkspaceListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  sort: WorkspaceListSortSchema.default('recent'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(24),
});
export type WorkspaceListQuery = z.infer<typeof WorkspaceListQuerySchema>;

export const WorkspaceListResSchema = z.object({
  data: z.array(WorkspaceWithMembersSchema),
  meta: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    hasMore: z.boolean(),
  }),
});

export const InviteSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  email: z.string().nullable(),
  role: z.enum(WorkspaceRole),
  status: z.string(),
  token: z.string(),
  isLink: z.boolean(),
  createdAt: z.date(),
});

export const WorkspaceLinkResSchema = z.object({
  token: z.string(),
  url: z.string(),
  role: z.enum(WorkspaceRole),
});

export const PendingInvitesResSchema = z.object({
  data: z.array(InviteSchema),
});

export const InviteMemberResSchema = z.object({
  member: WorkspaceMemberSchema.nullable(),
  invite: InviteSchema.nullable(),
});

export const CreateLinkBodySchema = z
  .object({
    role: z.enum([WorkspaceRole.EDITOR, WorkspaceRole.COMMENTER]).optional(),
  })
  .strict();

export const AcceptInviteBodySchema = z
  .object({
    token: z.string().min(1),
  })
  .strict();

export const AcceptInviteResSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const CreateWorkspaceBodySchema = z
  .object({
    name: z.string().min(1).max(100),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
    description: z.string().max(500).optional(),
  })
  .strict();

export const UpdateWorkspaceBodySchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).nullable().optional(),
  })
  .strict();

export const InvitableRoleSchema = z.enum([WorkspaceRole.EDITOR, WorkspaceRole.COMMENTER]);

export const InviteMemberBodySchema = z
  .object({
    email: z.string().email(),
    role: InvitableRoleSchema,
  })
  .strict();

export const UpdateMemberRoleBodySchema = z
  .object({
    role: InvitableRoleSchema,
  })
  .strict();

export const TransferOwnershipBodySchema = z
  .object({
    newOwnerUserId: z.string().uuid(),
  })
  .strict();

export type WorkspaceType = z.infer<typeof WorkspaceSchema>;
export type WorkspaceMemberType = z.infer<typeof WorkspaceMemberSchema>;
export type CreateWorkspaceBodyType = z.infer<typeof CreateWorkspaceBodySchema>;
export type UpdateWorkspaceBodyType = z.infer<typeof UpdateWorkspaceBodySchema>;
export type InviteMemberBodyType = z.infer<typeof InviteMemberBodySchema>;
export type UpdateMemberRoleBodyType = z.infer<typeof UpdateMemberRoleBodySchema>;
export type TransferOwnershipBodyType = z.infer<typeof TransferOwnershipBodySchema>;
export type CreateLinkBodyType = z.infer<typeof CreateLinkBodySchema>;
export type AcceptInviteBodyType = z.infer<typeof AcceptInviteBodySchema>;
