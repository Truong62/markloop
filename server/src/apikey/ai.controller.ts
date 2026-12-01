import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { PinListResDTO, PinResDTO } from 'src/pin/pin.dto';
import { isPublish } from 'src/shared/decorators/auth.decorator';
import { VersionResDTO } from 'src/version/version.dto';
import { AiService } from './ai.service';
import { AiKeyGuard } from './aiKey.guard';
import { AiKey } from './aiKeyContext.decorator';
import { AiPushVersionBodyDTO } from './apikey.dto';
import type { ApiKeyContext } from './apikey.service';

@Controller('ai')
@isPublish()
@UseGuards(AiKeyGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('projects/:projectId/feedback')
  @ZodSerializerDto(PinListResDTO)
  listFeedback(@Param('projectId') projectId: string, @AiKey() ctx: ApiKeyContext) {
    return this.aiService.listFeedback(projectId, ctx);
  }

  @Post('projects/:projectId/versions')
  @ZodSerializerDto(VersionResDTO)
  pushVersion(
    @Param('projectId') projectId: string,
    @Body() body: AiPushVersionBodyDTO,
    @AiKey() ctx: ApiKeyContext,
  ) {
    return this.aiService.pushVersion(projectId, body, ctx);
  }

  @Patch('pins/:pinId/applied')
  @ZodSerializerDto(PinResDTO)
  markApplied(@Param('pinId') pinId: string, @AiKey() ctx: ApiKeyContext) {
    return this.aiService.markApplied(pinId, ctx);
  }
}
