import { Module } from '@nestjs/common';
import { InviteController } from './invite.controller';
import { InviteRepository } from './invite.repo';
import { InviteService } from './invite.service';

@Module({
  controllers: [InviteController],
  providers: [InviteService, InviteRepository],
  exports: [InviteService],
})
export class InviteModule {}
