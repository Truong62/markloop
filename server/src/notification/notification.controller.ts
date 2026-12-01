import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { MessageResDTO } from 'src/auth/auth.dto';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { NotificationListQueryDTO, NotificationListResDTO } from './notification.dto';
import { NotificationService } from './notification.service';

@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @ZodSerializerDto(NotificationListResDTO)
  list(@ActiveUser('userId') userId: string, @Query() query: NotificationListQueryDTO) {
    return this.notificationService.list(userId, query);
  }

  @Patch('read-all')
  @ZodSerializerDto(MessageResDTO)
  markAllRead(@ActiveUser('userId') userId: string) {
    return this.notificationService.markAllRead(userId);
  }

  @Patch(':id/read')
  @ZodSerializerDto(MessageResDTO)
  markRead(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.notificationService.markRead(id, userId);
  }

  @Patch(':id/unread')
  @ZodSerializerDto(MessageResDTO)
  markUnread(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.notificationService.markUnread(id, userId);
  }
}
