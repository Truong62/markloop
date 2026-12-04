import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { BuildPromptBodyDTO } from './prompt.dto';
import { PromptService } from './prompt.service';

@Controller('projects/:projectId/prompt')
export class PromptController {
  constructor(private readonly promptService: PromptService) {}

  @Get('signals')
  getSignals(@Param('projectId') projectId: string, @ActiveUser('userId') userId: string) {
    return this.promptService.getSignals(projectId, userId);
  }

  @Post('build')
  @HttpCode(HttpStatus.OK)
  build(
    @Param('projectId') projectId: string,
    @Body() body: BuildPromptBodyDTO,
    @ActiveUser('userId') userId: string,
  ) {
    return this.promptService.build(projectId, body, userId);
  }
}
