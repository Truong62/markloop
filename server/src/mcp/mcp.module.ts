import { Module } from '@nestjs/common';
import { ApiKeyModule } from 'src/apikey/apikey.module';
import { NotificationModule } from 'src/notification/notification.module';
import { PinRepository } from 'src/pin/pin.repo';
import { ProjectRepository } from 'src/project/project.repo';
import { RealtimeModule } from 'src/realtime/realtime.module';
import { VersionRepository } from 'src/version/version.repo';
import { McpScopeService } from './mcp-scope.service';
import { McpSourceService } from './mcp-source.service';
import { McpController } from './mcp.controller';
import { WatchSessionService } from './watch-session.service';

@Module({
  imports: [ApiKeyModule, RealtimeModule, NotificationModule], // ApiKeyService + realtime + notify tagger
  controllers: [McpController],
  providers: [
    McpScopeService,
    McpSourceService,
    ProjectRepository,
    PinRepository,
    VersionRepository,
    WatchSessionService,
  ],
})
export class McpModule {}
