import { Body, Controller, Post } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { AcceptInviteBodyDTO, AcceptInviteResDTO } from './invite.dto';
import { InviteService } from './invite.service';

@Controller('invites')
export class InviteController {
  constructor(private readonly inviteService: InviteService) {}

  @Post('accept')
  @ZodSerializerDto(AcceptInviteResDTO)
  accept(@Body() body: AcceptInviteBodyDTO, @ActiveUser('userId') userId: string) {
    return this.inviteService.accept(body.token, userId);
  }
}
