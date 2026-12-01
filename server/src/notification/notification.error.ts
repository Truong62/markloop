import { NotFoundException } from '@nestjs/common';

export const NotificationNotFoundException = new NotFoundException('Notification not found');
