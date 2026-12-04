import { CSS_LANGS } from 'src/shared/constants/project.constants';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { PublicUserSchema as AuthorSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const VersionSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  n: z.number().int(),
  name: z.string().nullable(),
  status: z.enum(VersionStatus),
  htmlUrl: z.string().nullable(),
  htmlHash: z.string().nullable(),
  cssUrl: z.string().nullable(),
  scssUrl: z.string().nullable(),
  cssLang: z.string().nullable(),
  authorId: z.string().uuid().nullable(),
  reviewedById: z.string().uuid().nullable(),
  reviewedAt: z.date().nullable(),
  reviewNote: z.string().nullable(),
  createdAt: z.date(),
  author: AuthorSchema.nullable(),
  reviewedBy: AuthorSchema.nullable(),
});

export const VersionListResSchema = z.object({
  data: z.array(VersionSchema),
});

export const CreateVersionBodySchema = z
  .object({
    name: z.string().min(1).max(150).optional(),
    html: z.string().optional(),
    css: z.string().optional(),
    scss: z.string().optional(),
    cssLang: z.enum(CSS_LANGS).optional(),
  })
  .strict();

export const ReviewVersionBodySchema = z
  .object({
    note: z.string().max(1000).optional(),
  })
  .strict();

export type CreateVersionBodyType = z.infer<typeof CreateVersionBodySchema>;
export type ReviewVersionBodyType = z.infer<typeof ReviewVersionBodySchema>;
