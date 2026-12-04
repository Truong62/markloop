import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { OptionalAuth } from 'src/shared/decorators/optionalAuth.decorator';
import { RealtimeTokenService } from './realtime-token.service';
import { RealtimeTokenBodyDTO, RealtimeTokenResDTO } from './realtime.dto';

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtimeTokenService: RealtimeTokenService) {}

  @Post('token')
  @HttpCode(HttpStatus.OK)
  @OptionalAuth()
  @ZodSerializerDto(RealtimeTokenResDTO)
  issueToken(@Body() body: RealtimeTokenBodyDTO, @ActiveUser('userId') userId?: string) {
    return this.realtimeTokenService.issueToken(userId, body.projectId);
  }
}
