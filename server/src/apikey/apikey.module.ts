import { Module } from '@nestjs/common';
import { PinRepository } from 'src/pin/pin.repo';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { VersionRepository } from 'src/version/version.repo';
import { AgentController } from './agent.controller';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiKeyGuard } from './aiKey.guard';
import { ApiKeyController } from './apikey.controller';
import { ApiKeyRepository } from './apikey.repo';
import { ApiKeyService } from './apikey.service';

@Module({
  imports: [RealtimeModule], // AiService emits pin:status when AI marks applied
  controllers: [ApiKeyController, AgentController, AiController],
  providers: [ApiKeyService, ApiKeyRepository, AiService, AiKeyGuard, PinRepository, VersionRepository],
  exports: [ApiKeyService], // McpModule needs to verify x-api-key + PinModule needs to list/validate agents
})
export class ApiKeyModule {}
