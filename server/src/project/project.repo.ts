import { Injectable } from '@nestjs/common';
import type { Invite, Project, ProjectMember, WorkspaceRole } from 'generated/prisma/client';
import { Prisma } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import type {
  ProjectMemberRole,
  ProjectSourceType,
  ProjectVisibility,
} from 'src/shared/constants/project.constants';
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

  findManyForUser(userId: string, filter?: { workspaceId?: string }): Promise<ProjectWithRelations[]> {
    return this.prismaService.project.findMany({
      where: {
        ...(filter?.workspaceId ? { workspaceId: filter.workspaceId } : {}),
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

    const openStatuses = Prisma.sql`('OPEN', 'IN_PROGRESS', 'REOPENED')`;
    const openCount = Prisma.sql`COUNT(pin.id) FILTER (WHERE pin.status IN ${openStatuses})`;
    const totalCount = Prisma.sql`COUNT(pin.id)`;

    const havingClause =
      filter === 'todo'
        ? Prisma.sql`HAVING ${openCount} > 0`
        : filter === 'done'
          ? Prisma.sql`HAVING ${totalCount} > 0 AND ${openCount} = 0`
          : Prisma.empty;

    const orderClause =
      sort === 'name'
        ? Prisma.sql`ORDER BY p.name ASC`
        : sort === 'pins'
          ? Prisma.sql`ORDER BY ${totalCount} DESC, p."updatedAt" DESC`
          : Prisma.sql`ORDER BY p."updatedAt" DESC`;

    const baseFrom = Prisma.sql`
      FROM "projects" p
      LEFT JOIN "pins" pin ON pin."projectId" = p.id
      WHERE ${accessClause} ${workspaceClause} ${searchClause}
      GROUP BY p.id
      ${havingClause}
    `;

    const [rows, totalRows] = await Promise.all([
      this.prismaService.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT p.id ${baseFrom}
        ${orderClause}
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

  async statsForProjects(
    projectIds: string[],
  ): Promise<Map<string, { open: number; total: number; auto: number; decide: number }>> {
    const map = new Map<string, { open: number; total: number; auto: number; decide: number }>();
    for (const id of projectIds) map.set(id, { open: 0, total: 0, auto: 0, decide: 0 });
    if (projectIds.length === 0) return map;

    const [pinGroups, reviewGroups] = await Promise.all([
      this.prismaService.pin.groupBy({
        by: ['projectId', 'status'],
        where: { projectId: { in: projectIds } },
        _count: { _all: true },
      }),
      this.prismaService.version.groupBy({
        by: ['projectId'],
        where: { projectId: { in: projectIds }, status: 'REVIEW' },
        _count: { _all: true },
      }),
    ]);

    const openStatuses = new Set(['OPEN', 'IN_PROGRESS', 'REOPENED']);
    const autoStatuses = new Set(['APPLIED', 'VERIFIED']);
    for (const group of pinGroups) {
      const stats = map.get(group.projectId);
      if (!stats) continue;
      const count = group._count._all;
      stats.total += count;
      if (openStatuses.has(group.status)) stats.open += count;
      else if (autoStatuses.has(group.status)) stats.auto += count;
    }
    for (const group of reviewGroups) {
      const stats = map.get(group.projectId);
      if (stats) stats.decide = group._count._all;
    }
    return map;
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

  async isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    const member = await this.findWorkspaceMember(workspaceId, userId);
    return member !== null;
  }

  findWorkspaceMember(workspaceId: string, userId: string) {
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

  findLinkInvite(projectId: string): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { projectId, isLink: true, status: 'pending' },
    });
  }

  findPendingEmailInvite(projectId: string, email: string): Promise<Invite | null> {
    return this.prismaService.invite.findFirst({
      where: { projectId, email, isLink: false, status: 'pending' },
    });
  }

  findPendingInvites(projectId: string): Promise<Invite[]> {
    return this.prismaService.invite.findMany({
      where: { projectId, isLink: false, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    });
  }

  createInvite(data: {
    projectId: string;
    email?: string | null;
    role: WorkspaceRole;
    token: string;
    isLink: boolean;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<Invite> {
    return this.prismaService.invite.create({ data });
  }

  updateInviteRole(id: string, role: WorkspaceRole): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data: { role } });
  }

  // Rotate an expired invite in place (new token + expiry) instead of creating a second row — keeps the
  // "one pending link per project" partial unique index satisfied.
  refreshInvite(id: string, data: { token: string; expiresAt: Date; role?: WorkspaceRole }): Promise<Invite> {
    return this.prismaService.invite.update({ where: { id }, data });
  }
}
