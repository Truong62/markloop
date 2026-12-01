import { Module } from '@nestjs/common';
import { InviteModule } from 'src/invite/invite.module';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceRepository } from './workspace.repo';
import { WorkspaceService } from './workspace.service';

@Module({
  imports: [InviteModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService, WorkspaceRepository],
})
export class WorkspaceModule {}
