import { Controller, Get, Param } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { ActiveUser } from 'src/shared/decorators/activeUser.decorator';
import { ProjectAgentListResDTO } from './apikey.dto';
import { ApiKeyService } from './apikey.service';

@Controller('projects/:projectId/agents')
export class AgentController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Get()
  @ZodSerializerDto(ProjectAgentListResDTO)
  list(@Param('projectId') projectId: string, @ActiveUser('userId') userId: string) {
    return this.apiKeyService.listProjectAgents(projectId, userId);
  }
}
