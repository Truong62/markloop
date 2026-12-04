import { Module } from '@nestjs/common';
import { InviteModule } from 'src/invite/invite.module';
import { ProjectController } from './project.controller';
import { ProjectRepository } from './project.repo';
import { ProjectService } from './project.service';

@Module({
  imports: [InviteModule],
  controllers: [ProjectController],
  providers: [ProjectService, ProjectRepository],
})
export class ProjectModule {}
