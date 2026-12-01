import { createZodDto } from 'nestjs-zod';
import { NotificationListQuerySchema, NotificationListResSchema } from './notification.model';

export class NotificationListResDTO extends createZodDto(NotificationListResSchema) {}
export class NotificationListQueryDTO extends createZodDto(NotificationListQuerySchema) {}
