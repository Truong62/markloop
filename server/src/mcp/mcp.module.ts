import { Module } from '@nestjs/common';
import { ApiKeyModule } from 'src/apikey/apikey.module';
import { NotificationModule } from 'src/notification/notification.module';
import { PinRepository } from 'src/pin/pin.repo';
import { ProjectRepository } from 'src/project/project.repo';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { VersionRepository } from 'src/version/version.repo';
import { ChunkSessionService } from './chunk-session.service';
import { McpApplyService } from './mcp-apply.service';
import { McpChunkRepository } from './mcp-chunk.repo';
import { McpFeedbackService } from './mcp-feedback.service';
import { McpProjectRepository } from './mcp-project.repo';
import { McpScopeService } from './mcp-scope.service';
import { McpSourceService } from './mcp-source.service';
import { McpWatchLeaseRepository } from './mcp-watch-lease.repo';
import { McpController } from './mcp.controller';
import { McpServerFactory } from './mcp.server';
import { WatchSessionService } from './watch-session.service';

@Module({
  imports: [ApiKeyModule, RealtimeModule, NotificationModule],
  controllers: [McpController],
  providers: [
    McpServerFactory,
    McpScopeService,
    McpSourceService,
    McpApplyService,
    McpFeedbackService,
    McpProjectRepository,
    McpChunkRepository,
    McpWatchLeaseRepository,
    ChunkSessionService,
    WatchSessionService,
    ProjectRepository,
    PinRepository,
    VersionRepository,
  ],
})
export class McpModule {}
