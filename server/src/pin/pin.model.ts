import { AiStatus, PinStatus } from 'src/shared/constants/pin.constants';
import { PublicUserSchema as AuthorSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const MentionSchema = z.object({
  type: z.enum(['user', 'agent']),
  // user => userId; agent => apiKeyId.
  id: z.string().min(1).max(100),
  label: z.string().min(1).max(100),
  // Character offset in the text for rendering the chip (structured ref, doesn't drift since text isn't edited after sending).
  start: z.number().int().nonnegative(),
  length: z.number().int().positive(),
});

export const PinAnchorSchema = z.object({
  selector: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  px: z.number(),
  py: z.number(),
  elementText: z.string().optional(),
});

export const PinCommentSchema = z.object({
  id: z.string().uuid(),
  pinId: z.string().uuid(),
  parentCommentId: z.string().uuid().nullable(),
  authorId: z.string().uuid().nullable(),
  authorName: z.string().nullable(),
  text: z.string(),
  imageUrl: z.string().nullable(),
  kind: z.string(),
  versionLabel: z.string().nullable(),
  mentions: z.array(MentionSchema).nullable(),
  createdAt: z.date(),
  author: AuthorSchema.nullable(),
});

export const PinSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  versionId: z.string().uuid().nullable(),
  authorId: z.string().uuid().nullable(),
  authorName: z.string().nullable(),
  text: z.string(),
  status: z.enum(PinStatus),
  // Per-pin auto-fix opt-in: null = not chosen (NOT eligible), true = opted in, false = opted out.
  autoFix: z.boolean().nullable(),
  url: z.string().nullable(),
  anchor: PinAnchorSchema.nullable(),
  tag: z.string().nullable(),
  intentTags: z.array(z.string()).nullable(),
  mentions: z.array(MentionSchema).nullable(),
  snapshotUrl: z.string().nullable(),
  clarityScore: z.number().int().nullable(),
  imageUrl: z.string().nullable(),
  aiStatus: z.enum(AiStatus).nullable(),
  aiStatusNote: z.string().nullable(),
  aiStatusAt: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  author: AuthorSchema.nullable(),
});

export const PinWithCommentsSchema = PinSchema.extend({
  comments: z.array(PinCommentSchema),
});

export const PinListResSchema = z.object({
  data: z.array(PinWithCommentsSchema),
});

export const CreatePinBodySchema = z
  .object({
    text: z.string().max(2000).default(''),
    anchor: PinAnchorSchema,
    url: z.string().optional(),
    tag: z.string().max(50).optional(),
    versionId: z.string().uuid().optional(),
    authorName: z.string().min(1).max(100).optional(),
    imageUrl: z.string().max(8000).optional(),
    anonymous: z.boolean().optional(),
    // Commenter opts this feedback into the auto-fix loop.
    autoFix: z.boolean().optional(),
    mentions: z.array(MentionSchema).max(20).optional(),
  })
  .strict()
  .refine((b) => b.text.trim().length > 0 || !!b.imageUrl?.trim(), {
    message: 'Content or at least one image is required',
    path: ['text'],
  });

export const UpdatePinStatusBodySchema = z
  .object({
    status: z.enum(PinStatus),
  })
  .strict();

export const UpdatePinAiStatusBodySchema = z
  .object({
    status: z.enum(AiStatus),
    note: z.string().max(200).optional(),
  })
  .strict();

export const UpdatePinTextBodySchema = z
  .object({
    text: z.string().min(1).max(2000),
  })
  .strict();

export const UpdatePinTagsBodySchema = z
  .object({
    tags: z.array(z.string().min(1).max(40)).max(20),
  })
  .strict();

export const CreateCommentBodySchema = z
  .object({
    text: z.string().max(2000).default(''),
    parentCommentId: z.string().uuid().optional(),
    authorName: z.string().min(1).max(100).optional(),
    imageUrl: z.string().max(8000).optional(),
    anonymous: z.boolean().optional(),
    mentions: z.array(MentionSchema).max(20).optional(),
  })
  .strict()
  .refine((b) => b.text.trim().length > 0 || !!b.imageUrl?.trim(), {
    message: 'Content or at least one image is required',
    path: ['text'],
  });

export type MentionType = z.infer<typeof MentionSchema>;
export type PinAnchorType = z.infer<typeof PinAnchorSchema>;
export type CreatePinBodyType = z.infer<typeof CreatePinBodySchema>;
export type UpdatePinStatusBodyType = z.infer<typeof UpdatePinStatusBodySchema>;
export type UpdatePinAiStatusBodyType = z.infer<typeof UpdatePinAiStatusBodySchema>;
export type UpdatePinTextBodyType = z.infer<typeof UpdatePinTextBodySchema>;
export type UpdatePinTagsBodyType = z.infer<typeof UpdatePinTagsBodySchema>;
export type CreateCommentBodyType = z.infer<typeof CreateCommentBodySchema>;
