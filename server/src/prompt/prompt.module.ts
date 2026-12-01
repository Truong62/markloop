import { Module } from '@nestjs/common';
import { PinRepository } from 'src/pin/pin.repo';
import { ProjectRepository } from 'src/project/project.repo';
import { PromptController } from './prompt.controller';
import { PromptService } from './prompt.service';

@Module({
  controllers: [PromptController],
  providers: [PromptService, PinRepository, ProjectRepository],
})
export class PromptModule {}
