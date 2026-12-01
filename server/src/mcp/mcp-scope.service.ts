import { Injectable } from '@nestjs/common';
import type { Prisma, Project } from 'generated/prisma/client';
import type { ApiKeyContext } from 'src/apikey/apikey.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProjectRepository } from 'src/project/project.repo';
import { RealtimeGateway } from 'src/realtime/realtime.gateway';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';
import { AccessService } from 'src/shared/service/access.service';

const MCP_SEEN_THROTTLE_MS = 30_000;

@Injectable()
export class McpScopeService {
  private readonly mcpSeenTouchedAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectRepo: ProjectRepository,
    private readonly accessService: AccessService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async canEditProject(ctx: ApiKeyContext, projectId: string): Promise<boolean> {
    if (ctx.scope === ApiKeyScope.MASTER) return true;
    if (ctx.scope === ApiKeyScope.PROJECT) return ctx.projectId === projectId;
    const access = await this.accessService.resolve(projectId, ctx.ownerId);
    return !!access && this.accessService.canEdit(access);
  }

  async visibleProjects(ctx: ApiKeyContext): Promise<Project[]> {
    if (ctx.scope === ApiKeyScope.MASTER) {
      return this.prisma.project.findMany({ orderBy: { createdAt: 'desc' } });
    }
    if (ctx.scope === ApiKeyScope.PROJECT) {
      if (!ctx.projectId) return [];
      const p = await this.prisma.project.findUnique({ where: { id: ctx.projectId } });
      return p ? [p] : [];
    }
    const list = await this.projectRepo.findManyForUser(ctx.ownerId);
    return list;
  }

  async resolveProject(ctx: ApiKeyContext, input: string): Promise<Project | null> {
    const raw = String(input || '').trim();
    // An empty/1-char query would substring-match essentially every project — refuse to guess.
    if (!raw) return null;
    const found = await this.findProjectMatch(ctx, raw);
    if (found) this.touchMcpSeen(found.id);
    return found;
  }

  // Targeted resolution (exact id → slug → name) instead of loading every visible project (with member
  // includes) on every tool call just to resolve one name. Only the fuzzy substring match still falls back
  // to the visible-projects scan — it is the rare path (agents normally pass an id/slug/exact name).
  private async findProjectMatch(ctx: ApiKeyContext, raw: string): Promise<Project | null> {
    const q = raw.toLowerCase();
    if (ctx.scope === ApiKeyScope.PROJECT) {
      // Project-scoped keys can only ever match their single project — one findUnique, match in memory.
      const [only] = await this.visibleProjects(ctx);
      if (!only) return null;
      const matches =
        only.id === raw ||
        only.slug === raw ||
        (only.name || '').toLowerCase() === q ||
        (q.length >= 2 &&
          ((only.name || '').toLowerCase().includes(q) || only.slug.toLowerCase().includes(q)));
      return matches ? only : null;
    }
    const scopeWhere = ctx.scope === ApiKeyScope.MASTER ? {} : this.memberAccessWhere(ctx.ownerId);
    // Ambiguous exact-name matches keep the old scan's pick: MASTER scanned createdAt desc, OWNER updatedAt desc.
    const orderBy: Prisma.ProjectOrderByWithRelationInput =
      ctx.scope === ApiKeyScope.MASTER ? { createdAt: 'desc' } : { updatedAt: 'desc' };
    return (
      (await this.prisma.project.findFirst({ where: { AND: [scopeWhere, { id: raw }] } })) ??
      (await this.prisma.project.findFirst({ where: { AND: [scopeWhere, { slug: raw }] } })) ??
      (await this.prisma.project.findFirst({
        where: { AND: [scopeWhere, { name: { equals: raw, mode: 'insensitive' } }] },
        orderBy,
      })) ??
      (q.length >= 2 ? await this.findBySubstringScan(ctx, q) : null)
    );
  }

  private async findBySubstringScan(ctx: ApiKeyContext, q: string): Promise<Project | null> {
    const list = await this.visibleProjects(ctx);
    return (
      list.find((p) => (p.name || '').toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)) ?? null
    );
  }

  // Same access rule as ProjectRepository.findManyForUser: owner, direct member, or workspace member.
  private memberAccessWhere(userId: string): Prisma.ProjectWhereInput {
    return {
      OR: [
        { ownerId: userId },
        { members: { some: { userId } } },
        { workspace: { members: { some: { userId } } } },
      ],
    };
  }

  private touchMcpSeen(projectId: string): void {
    const now = Date.now();
    const last = this.mcpSeenTouchedAt.get(projectId);
    if (last !== undefined && now - last < MCP_SEEN_THROTTLE_MS) return;
    this.mcpSeenTouchedAt.set(projectId, now);
    void this.prisma.project
      .update({ where: { id: projectId }, data: { mcpSeenAt: new Date(now) } })
      .then(() => this.realtimeGateway.emitAgentSeen(projectId))
      .catch(() => {
        this.mcpSeenTouchedAt.delete(projectId);
      });
  }
}
