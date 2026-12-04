import { Injectable, Logger } from '@nestjs/common';
import type { Project } from 'generated/prisma/client';
import type { ApiKeyContext } from 'src/apikey/apikey.service';
import { ProjectRepository } from 'src/project/project.repo';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import { SharedUserRepository } from 'src/shared/repository/sharedUser.repo';
import { AccessService } from 'src/shared/service/access.service';
import { McpProjectRepository } from './mcp-project.repo';
import { formatErrorMessage } from './mcp-text';

const MCP_SEEN_THROTTLE_MS = 30_000;
const MIN_SUBSTRING_QUERY_LENGTH = 2;

const containsQuery = (project: Project, query: string): boolean =>
  (project.name || '').toLowerCase().includes(query) || project.slug.toLowerCase().includes(query);

const matchesProjectQuery = (project: Project, rawInput: string, query: string): boolean =>
  project.id === rawInput ||
  project.slug === rawInput ||
  (project.name || '').toLowerCase() === query ||
  (query.length >= MIN_SUBSTRING_QUERY_LENGTH && containsQuery(project, query));

@Injectable()
export class McpScopeService {
  private readonly logger = new Logger(McpScopeService.name);
  private readonly mcpSeenTouchedAt = new Map<string, number>();

  constructor(
    private readonly mcpProjectRepo: McpProjectRepository,
    private readonly projectRepo: ProjectRepository,
    private readonly accessService: AccessService,
    private readonly realtimeGateway: RealtimeGateway,
    private readonly sharedUserRepository: SharedUserRepository,
  ) {}

  async canEditProject(ctx: ApiKeyContext, projectId: string): Promise<boolean> {
    if (ctx.scope === ApiKeyScope.MASTER) return true;
    if (ctx.scope === ApiKeyScope.PROJECT) return ctx.projectId === projectId;
    const access = await this.accessService.resolve(projectId, ctx.ownerId);
    return !!access && this.accessService.canEdit(access);
  }

  async visibleProjects(ctx: ApiKeyContext): Promise<Project[]> {
    if (ctx.scope === ApiKeyScope.MASTER) return this.mcpProjectRepo.findAllNewestFirst();
    if (ctx.scope === ApiKeyScope.PROJECT) {
      if (!ctx.projectId) return [];
      const project = await this.mcpProjectRepo.findById(ctx.projectId);
      return project ? [project] : [];
    }
    return this.projectRepo.findManyForUser(ctx.ownerId);
  }

  async resolveProject(ctx: ApiKeyContext, input: string): Promise<Project | null> {
    const raw = String(input || '').trim();
    // An empty/1-char query would substring-match essentially every project — refuse to guess.
    if (!raw) return null;
    const found = await this.findProjectMatch(ctx, raw);
    if (found) this.touchMcpSeen(found.id);
    return found;
  }

  async transferProjectOwnership(
    ctx: ApiKeyContext,
    project: Project,
    newOwnerEmail: string,
  ): Promise<string> {
    const isOwner = project.ownerId === ctx.ownerId;
    if (ctx.scope !== ApiKeyScope.MASTER && !isOwner) {
      return `(không transfer được — key bạn dùng không phải owner project "${project.slug}". Chỉ owner hiện tại hoặc master key được chuyển.)`;
    }
    const newOwner = await this.sharedUserRepository.findUnique({ email: newOwnerEmail });
    if (!newOwner) return `(không thấy user với email "${newOwnerEmail}".)`;
    await this.mcpProjectRepo.updateOwner(project.id, newOwner.id);
    return `✓ Project "${project.slug}" đã chuyển owner sang ${newOwner.name} (${newOwner.email}).`;
  }

  private async findProjectMatch(ctx: ApiKeyContext, rawInput: string): Promise<Project | null> {
    const query = rawInput.toLowerCase();
    if (ctx.scope === ApiKeyScope.PROJECT) {
      const [onlyProject] = await this.visibleProjects(ctx);
      if (!onlyProject) return null;
      return matchesProjectQuery(onlyProject, rawInput, query) ? onlyProject : null;
    }
    const isMaster = ctx.scope === ApiKeyScope.MASTER;
    const memberUserId = isMaster ? null : ctx.ownerId;
    return (
      (await this.mcpProjectRepo.findAccessibleById(rawInput, memberUserId)) ??
      (await this.mcpProjectRepo.findAccessibleBySlug(rawInput, memberUserId)) ??
      (await this.mcpProjectRepo.findAccessibleByName(
        rawInput,
        memberUserId,
        isMaster ? 'createdAt' : 'updatedAt',
      )) ??
      (query.length >= MIN_SUBSTRING_QUERY_LENGTH ? await this.findBySubstringScan(ctx, query) : null)
    );
  }

  private async findBySubstringScan(ctx: ApiKeyContext, query: string): Promise<Project | null> {
    const projects = await this.visibleProjects(ctx);
    return projects.find((project) => containsQuery(project, query)) ?? null;
  }

  private touchMcpSeen(projectId: string): void {
    const now = Date.now();
    const lastTouchedAt = this.mcpSeenTouchedAt.get(projectId);
    if (lastTouchedAt !== undefined && now - lastTouchedAt < MCP_SEEN_THROTTLE_MS) return;
    this.mcpSeenTouchedAt.set(projectId, now);
    void this.mcpProjectRepo
      .touchMcpSeen(projectId, new Date(now))
      .then(() => this.realtimeGateway.emitAgentSeen(projectId))
      .catch((error: unknown) => {
        this.mcpSeenTouchedAt.delete(projectId);
        this.logger.warn(`touchMcpSeen failed for project ${projectId}: ${formatErrorMessage(error)}`);
      });
  }
}
