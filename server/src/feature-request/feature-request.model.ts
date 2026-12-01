import { FeatureRequestStatus } from 'generated/prisma/client';
import { z } from 'zod';

const AuthorSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatar: z.string().nullable(),
});

export const FeatureRequestItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  images: z.array(z.string()),
  status: z.enum(FeatureRequestStatus),
  voteCount: z.number().int(),
  commentCount: z.number().int(),
  hasVoted: z.boolean(),
  author: AuthorSchema,
  createdAt: z.date(),
});

export const FeatureRequestCommentSchema = z.object({
  id: z.string(),
  content: z.string(),
  author: AuthorSchema,
  createdAt: z.date(),
});

export const FeatureRequestListResSchema = z.object({
  data: z.array(FeatureRequestItemSchema),
});

export const FeatureRequestDetailResSchema = FeatureRequestItemSchema.extend({
  comments: z.array(FeatureRequestCommentSchema),
});

export const CreateFeatureRequestBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1).max(5000),
    // S3 keys from the presign upload; resolved to public URLs on read.
    images: z.array(z.string().max(2048)).max(6).optional(),
  })
  .strict();

export const CreateCommentBodySchema = z
  .object({
    content: z.string().trim().min(1).max(2000),
  })
  .strict();

export const VoteResSchema = z.object({
  voted: z.boolean(),
  voteCount: z.number().int(),
});

export type FeatureRequestItemType = z.infer<typeof FeatureRequestItemSchema>;
export type FeatureRequestCommentType = z.infer<typeof FeatureRequestCommentSchema>;
export type FeatureRequestDetailType = z.infer<typeof FeatureRequestDetailResSchema>;
export type CreateFeatureRequestBodyType = z.infer<typeof CreateFeatureRequestBodySchema>;
export type CreateCommentBodyType = z.infer<typeof CreateCommentBodySchema>;
export type VoteResType = z.infer<typeof VoteResSchema>;
