import {
  ProjectMemberRole,
  ProjectSourceType,
  ProjectVisibility,
} from 'src/shared/constants/project.constants';
import { PublicUserSchema as OwnerSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const ProjectMemberSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  userId: z.string().uuid(),
  role: z.enum(ProjectMemberRole),
  createdAt: z.date(),
  user: OwnerSchema,
});

export const ProjectInvitableRoleSchema = z.enum([ProjectMemberRole.EDITOR, ProjectMemberRole.COMMENTER]);

export const InviteProjectMemberBodySchema = z
  .object({
    email: z.string().email(),
    role: ProjectInvitableRoleSchema,
  })
  .strict();

export const UpdateProjectMemberRoleBodySchema = z
  .object({
    role: ProjectInvitableRoleSchema,
  })
  .strict();

export const ProjectInviteSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid().nullable(),
  email: z.string().nullable(),
  role: z.string(),
  status: z.string(),
  token: z.string(),
  isLink: z.boolean(),
  createdAt: z.date(),
});

export const InviteProjectMemberResSchema = z.object({
  member: ProjectMemberSchema.nullable(),
  invite: ProjectInviteSchema.nullable(),
});

export const ProjectLinkResSchema = z.object({
  token: z.string(),
  url: z.string(),
  role: z.string(),
});

export const ProjectPendingInvitesResSchema = z.object({
  data: z.array(ProjectInviteSchema),
});

export const CreateProjectLinkBodySchema = z
  .object({
    role: ProjectInvitableRoleSchema.optional(),
  })
  .strict();

export const ProjectSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  sourceType: z.enum(ProjectSourceType),
  prototypeUrl: z.string(),
  cssUrl: z.string().nullable(),
  scssUrl: z.string().nullable(),
  cssLang: z.string().nullable(),
  originalUrl: z.string().nullable(),
  thumbnail: z.string().nullable(),
  enabled: z.boolean(),
  // Project-level auto-fix gate (default true). Client renders the toggle in Settings; MCP reads it to filter feedback.
  allowAutoFix: z.boolean(),
  // When true: a new version is approved and published immediately, skipping review (default false).
  autoApprove: z.boolean(),
  visibility: z.enum(ProjectVisibility),
  mcpSeenAt: z.date().nullable(),
  workspaceId: z.string().uuid().nullable(),
  ownerId: z.string().uuid().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const ProjectWithRelationsSchema = ProjectSchema.extend({
  owner: OwnerSchema.nullable(),
  workspace: z.object({ id: z.string().uuid(), name: z.string(), slug: z.string() }).nullable(),
  members: z.array(ProjectMemberSchema),
  myRole: z.enum(['OWNER', 'EDITOR', 'COMMENTER', 'NONE']).optional(),
  stats: z
    .object({
      open: z.number().int().nonnegative(),
      total: z.number().int().nonnegative(),
      auto: z.number().int().nonnegative(),
      decide: z.number().int().nonnegative(),
    })
    .optional(),
});

export const ProjectListFilterSchema = z.enum(['all', 'todo', 'done']);
export const ProjectListSortSchema = z.enum(['recent', 'name', 'pins']);

export const ProjectListQuerySchema = z.object({
  workspaceId: z.string().uuid().optional(),
  q: z.string().trim().max(200).optional(),
  filter: ProjectListFilterSchema.default('all'),
  sort: ProjectListSortSchema.default('recent'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(24),
});
export type ProjectListQuery = z.infer<typeof ProjectListQuerySchema>;

export const ListMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});

export const ProjectListResSchema = z.object({
  data: z.array(ProjectWithRelationsSchema),
  meta: ListMetaSchema,
});

export const ProjectSourceResSchema = z.object({
  html: z.string(),
  css: z.string(),
  scss: z.string().nullable(),
  cssLang: z.string().nullable(),
});

export const ValidateSourceBodySchema = z
  .object({
    url: z
      .string()
      .trim()
      .max(2048)
      .url()
      .refine((v) => /^https?:\/\//i.test(v), 'URL must use http or https'),
  })
  .strict();

// Kept broader than what the current fetchHtml() can distinguish (it only exposes string | null) so the
// client-facing contract doesn't need to change if the fetcher later reports more granular failures.
export const ValidateSourceReasonSchema = z.enum([
  'unreachable',
  'blocked',
  'not_html',
  'too_large',
  'timeout',
]);

export const ValidateSourceResSchema = z.object({
  ok: z.boolean(),
  reason: ValidateSourceReasonSchema.optional(),
  title: z.string().optional(),
});

export const CreateProjectBodySchema = z
  .object({
    name: z.string().min(1).max(150),
    slug: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
    visibility: z.enum(ProjectVisibility).default(ProjectVisibility.PRIVATE),
    workspaceId: z.string().uuid().nullish(),
    sourceType: z.enum(ProjectSourceType),
    prototypeUrl: z.string().url().optional(),
    html: z.string().min(1).optional(),
    css: z.string().nullish(),
    scss: z.string().nullish(),
    cssLang: z.enum(['css', 'scss']).nullish(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.sourceType === ProjectSourceType.URL && !val.prototypeUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['prototypeUrl'],
        message: 'prototypeUrl is required when the source is URL',
      });
    }
    if (val.sourceType === ProjectSourceType.HTML && !val.html) {
      ctx.addIssue({
        code: 'custom',
        path: ['html'],
        message: 'html is required when the source is HTML',
      });
    }
  });

export const UpdateProjectBodySchema = z
  .object({
    name: z.string().min(1).max(150).optional(),
    visibility: z.enum(ProjectVisibility).optional(),
    enabled: z.boolean().optional(),
    // Owner toggles the project-level auto-fix gate.
    allowAutoFix: z.boolean().optional(),
    // Owner toggles automatic version approval.
    autoApprove: z.boolean().optional(),
    workspaceId: z.string().uuid().nullable().optional(),
  })
  .strict();

export type ProjectType = z.infer<typeof ProjectSchema>;
export type CreateProjectBodyType = z.infer<typeof CreateProjectBodySchema>;
export type UpdateProjectBodyType = z.infer<typeof UpdateProjectBodySchema>;
export type InviteProjectMemberBodyType = z.infer<typeof InviteProjectMemberBodySchema>;
export type UpdateProjectMemberRoleBodyType = z.infer<typeof UpdateProjectMemberRoleBodySchema>;
export type CreateProjectLinkBodyType = z.infer<typeof CreateProjectLinkBodySchema>;
export type ValidateSourceBodyType = z.infer<typeof ValidateSourceBodySchema>;
export type ValidateSourceReason = z.infer<typeof ValidateSourceReasonSchema>;
