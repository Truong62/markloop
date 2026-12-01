import { NotificationType } from 'src/shared/constants/notification.constants';
import { PublicUserSchema as ActorSchema } from 'src/shared/models/sharedUser.model';
import z from 'zod';

export const NotificationSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(NotificationType),
  userId: z.string().uuid(),
  projectId: z.string().uuid(),
  pinId: z.string().uuid().nullable(),
  actorId: z.string().uuid().nullable(),
  actorName: z.string().nullable(),
  readAt: z.date().nullable(),
  createdAt: z.date(),
  actor: ActorSchema.nullable(),
  project: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
  }),
  pin: z
    .object({
      id: z.string().uuid(),
      text: z.string(),
    })
    .nullable(),
});

export const NotificationListResSchema = z.object({
  data: z.array(NotificationSchema),
  unreadCount: z.number().int(),
  nextCursor: z.string().uuid().nullable(),
});

export const NotificationListQuerySchema = z
  .object({
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type NotificationListResType = z.infer<typeof NotificationListResSchema>;
export type NotificationListQueryType = z.infer<typeof NotificationListQuerySchema>;
