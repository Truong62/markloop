import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { MessageResDTO } from 'src/auth/auth.dto';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { OptionalAuth } from 'src/shared/decorators/optionalAuth.decorator';
import {
  CreateCommentBodyDTO,
  CreatePinBodyDTO,
  PinCommentResDTO,
  PinListResDTO,
  PinResDTO,
  UpdatePinAiStatusBodyDTO,
  UpdatePinStatusBodyDTO,
  UpdatePinTagsBodyDTO,
  UpdatePinTextBodyDTO,
} from './pin.dto';
import { PinService } from './pin.service';

@Controller()
export class PinController {
  constructor(private readonly pinService: PinService) {}

  @Get('projects/:projectId/pins')
  @OptionalAuth()
  @ZodSerializerDto(PinListResDTO)
  list(@Param('projectId') projectId: string, @ActiveUser('userId') userId?: string) {
    return this.pinService.listByProject(projectId, userId);
  }

  @Post('projects/:projectId/pins')
  @ZodSerializerDto(PinResDTO)
  create(
    @Param('projectId') projectId: string,
    @Body() body: CreatePinBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.create(projectId, body, userId);
  }

  @Patch('pins/:id/status')
  @ZodSerializerDto(PinResDTO)
  updateStatus(
    @Param('id') id: string,
    @Body() body: UpdatePinStatusBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.updateStatus(id, body.status, userId);
  }

  @Patch('pins/:id/ai-status')
  @ZodSerializerDto(PinResDTO)
  setAiStatus(
    @Param('id') id: string,
    @Body() body: UpdatePinAiStatusBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.setAiStatus(id, userId, body);
  }

  @Patch('pins/:id')
  @ZodSerializerDto(PinResDTO)
  updateText(
    @Param('id') id: string,
    @Body() body: UpdatePinTextBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.updateText(id, body.text, userId);
  }

  @Patch('pins/:id/tags')
  @ZodSerializerDto(PinResDTO)
  setTags(@Param('id') id: string, @Body() body: UpdatePinTagsBodyDTO, @ActiveUser('userId') userId: string) {
    return this.pinService.setTags(id, body.tags, userId);
  }

  @Delete('pins/:id')
  @ZodSerializerDto(MessageResDTO)
  delete(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.pinService.delete(id, userId);
  }

  @Patch('comments/:id')
  @ZodSerializerDto(PinCommentResDTO)
  updateComment(
    @Param('id') id: string,
    @Body() body: UpdatePinTextBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.updateComment(id, body.text, userId);
  }

  @Delete('comments/:id')
  @ZodSerializerDto(MessageResDTO)
  deleteComment(@Param('id') id: string, @ActiveUser('userId') userId: string) {
    return this.pinService.deleteComment(id, userId);
  }

  @Post('pins/:id/comments')
  @ZodSerializerDto(PinCommentResDTO)
  addComment(
    @Param('id') id: string,
    @Body() body: CreateCommentBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.pinService.addComment(id, body, userId);
  }
}
