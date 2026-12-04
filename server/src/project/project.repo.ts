import { Injectable } from '@nestjs/common';
import type { Project, ProjectMember, WorkspaceMember } from 'generated/prisma/client';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { PinStatus } from 'src/shared/constants/pin.constants';
import type {
  ProjectMemberRole,
  ProjectSourceType,
  ProjectVisibility,
} from 'src/shared/constants/project.constants';
import { VersionStatus } from 'src/shared/constants/version.constants';
import { userPublicSelect } from 'src/shared/repository/select';
import type { ProjectListQuery } from './project.model';

const projectInclude = {
  owner: { select: userPublicSelect },
  workspace: { select: { id: true, name: true, slug: true } },
  members: {
    include: { user: { select: userPublicSelect } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.ProjectInclude;

export type ProjectWithRelations = Prisma.ProjectGetPayload<{
  include: typeof projectInclude;
}>;

export type ProjectPinStats = { open: number; total: number; auto: number; decide: number };

const EMPTY_PIN_STATS: ProjectPinStats = { open: 0, total: 0, auto: 0, decide: 0 };
const OPEN_PIN_STATUSES: ReadonlySet<PinStatus> = new Set([
  PinStatus.OPEN,
  PinStatus.IN_PROGRESS,
  PinStatus.REOPENED,
]);
const AUTO_APPLIED_PIN_STATUSES: ReadonlySet<PinStatus> = new Set([PinStatus.APPLIED, PinStatus.VERIFIED]);

const OPEN_PIN_STATUSES_SQL = Prisma.sql`('OPEN', 'IN_PROGRESS', 'REOPENED')`;
const OPEN_PIN_COUNT_SQL = Prisma.sql`COUNT(pin.id) FILTER (WHERE pin.status IN ${OPEN_PIN_STATUSES_SQL})`;
const TOTAL_PIN_COUNT_SQL = Prisma.sql`COUNT(pin.id)`;

const HAVING_BY_FILTER: Record<ProjectListQuery['filter'], Prisma.Sql> = {
  all: Prisma.empty,
  todo: Prisma.sql`HAVING ${OPEN_PIN_COUNT_SQL} > 0`,
  done: Prisma.sql`HAVING ${TOTAL_PIN_COUNT_SQL} > 0 AND ${OPEN_PIN_COUNT_SQL} = 0`,
};

const ORDER_BY_SORT: Record<ProjectListQuery['sort'], Prisma.Sql> = {
  recent: Prisma.sql`ORDER BY p."updatedAt" DESC`,
  name: Prisma.sql`ORDER BY p.name ASC`,
  pins: Prisma.sql`ORDER BY ${TOTAL_PIN_COUNT_SQL} DESC, p."updatedAt" DESC`,
};

@Injectable()
export class ProjectRepository {
  constructor(private readonly prismaService: PrismaService) {}

  create(data: {
    name: string;
    slug: string;
    sourceType: ProjectSourceType;
    prototypeUrl: string;
    cssUrl?: string | null;
    scssUrl?: string | null;
    cssLang?: string | null;
    originalUrl?: string | null;
    thumbnail?: string | null;
    visibility: ProjectVisibility;
    workspaceId?: string | null;
    ownerId: string;
  }): Promise<ProjectWithRelations> {
    return this.prismaService.project.create({
      data,
      include: projectInclude,
    });
  }

  findManyForUser(userId: string): Promise<ProjectWithRelations[]> {
    return this.prismaService.project.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
          { workspace: { members: { some: { userId } } } },
        ],
      },
      include: projectInclude,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findPageForUser(userId: string, query: ProjectListQuery): Promise<{ ids: string[]; total: number }> {
    const { workspaceId, q, filter, sort, page, limit } = query;

    const accessClause = Prisma.sql`(
      p."ownerId" = ${userId}
      OR EXISTS (SELECT 1 FROM "project_members" pm WHERE pm."projectId" = p.id AND pm."userId" = ${userId})
      OR EXISTS (
        SELECT 1 FROM "workspace_members" wm
        WHERE wm."workspaceId" = p."workspaceId" AND wm."userId" = ${userId}
      )
    )`;
    const workspaceClause = workspaceId ? Prisma.sql`AND p."workspaceId" = ${workspaceId}` : Prisma.empty;
    const searchClause = q && q.length > 0 ? Prisma.sql`AND p.name ILIKE ${'%' + q + '%'}` : Prisma.empty;

    const baseFrom = Prisma.sql`
      FROM "projects" p
      LEFT JOIN "pins" pin ON pin."projectId" = p.id
      WHERE ${accessClause} ${workspaceClause} ${searchClause}
      GROUP BY p.id
      ${HAVING_BY_FILTER[filter]}
    `;

    const [rows, totalRows] = await Promise.all([
      this.prismaService.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT p.id ${baseFrom}
        ${ORDER_BY_SORT[sort]}
        LIMIT ${limit} OFFSET ${(page - 1) * limit}
      `),
      this.prismaService.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count FROM (SELECT p.id ${baseFrom}) sub
      `),
    ]);

    return {
      ids: rows.map((r) => r.id),
      total: Number(totalRows[0]?.count ?? 0),
    };
  }

  findManyByIds(ids: string[]): Promise<ProjectWithRelations[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prismaService.project.findMany({
      where: { id: { in: ids } },
      include: projectInclude,
    });
  }

  async countPinStatsByProject(projectIds: string[]): Promise<Map<string, ProjectPinStats>> {
    const statsByProject = new Map<string, ProjectPinStats>();
    for (const id of projectIds) statsByProject.set(id, { ...EMPTY_PIN_STATS });
    if (projectIds.length === 0) return statsByProject;

    const [pinGroups, reviewGroups] = await Promise.all([
      this.prismaService.pin.groupBy({
        by: ['projectId', 'status'],
        where: { projectId: { in: projectIds } },
        _count: { _all: true },
      }),
      this.prismaService.version.groupBy({
        by: ['projectId'],
        where: { projectId: { in: projectIds }, status: VersionStatus.REVIEW },
        _count: { _all: true },
      }),
    ]);

    for (const group of pinGroups) {
      const stats = statsByProject.get(group.projectId);
      if (!stats) continue;
      const count = group._count._all;
      stats.total += count;
      if (OPEN_PIN_STATUSES.has(group.status)) stats.open += count;
      else if (AUTO_APPLIED_PIN_STATUSES.has(group.status)) stats.auto += count;
    }
    for (const group of reviewGroups) {
      const stats = statsByProject.get(group.projectId);
      if (stats) stats.decide = group._count._all;
    }
    return statsByProject;
  }

  findById(id: string): Promise<ProjectWithRelations | null> {
    return this.prismaService.project.findUnique({
      where: { id },
      include: projectInclude,
    });
  }

  findBySlug(slug: string): Promise<Project | null> {
    return this.prismaService.project.findUnique({ where: { slug } });
  }

  findBySlugWithRelations(slug: string): Promise<ProjectWithRelations | null> {
    return this.prismaService.project.findUnique({
      where: { slug },
      include: projectInclude,
    });
  }

  update(
    id: string,
    data: {
      name?: string;
      visibility?: ProjectVisibility;
      enabled?: boolean;
      allowAutoFix?: boolean;
      autoApprove?: boolean;
      workspaceId?: string | null;
    },
  ): Promise<ProjectWithRelations> {
    return this.prismaService.project.update({
      where: { id },
      data,
      include: projectInclude,
    });
  }

  delete(id: string): Promise<Project> {
    return this.prismaService.project.delete({ where: { id } });
  }

  findWorkspaceMember(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.prismaService.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
  }

  findMember(projectId: string, userId: string): Promise<ProjectMember | null> {
    return this.prismaService.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
  }

  createMember(data: { projectId: string; userId: string; role: ProjectMemberRole }): Promise<ProjectMember> {
    return this.prismaService.projectMember.create({ data });
  }

  updateMemberRole(id: string, role: ProjectMemberRole): Promise<ProjectMember> {
    return this.prismaService.projectMember.update({ where: { id }, data: { role } });
  }

  deleteMember(id: string): Promise<ProjectMember> {
    return this.prismaService.projectMember.delete({ where: { id } });
  }
}
