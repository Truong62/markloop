import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

export const EffectiveRole = {
  NONE: 'NONE',
  COMMENTER: 'COMMENTER',
  EDITOR: 'EDITOR',
  OWNER: 'OWNER',
} as const;
export type EffectiveRole = (typeof EffectiveRole)[keyof typeof EffectiveRole];

const RANK: Record<EffectiveRole, number> = {
  NONE: 0,
  COMMENTER: 1,
  EDITOR: 2,
  OWNER: 3,
};

export interface ProjectAccess {
  projectId: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  ownerId: string | null;
  role: EffectiveRole;
}

@Injectable()
export class AccessService {
  constructor(private readonly prismaService: PrismaService) {}

  private higher(a: EffectiveRole, b: EffectiveRole): EffectiveRole {
    return RANK[a] >= RANK[b] ? a : b;
  }

  async resolve(projectId: string, userId?: string): Promise<ProjectAccess | null> {
    if (!userId) {
      const project = await this.prismaService.project.findUnique({
        where: { id: projectId },
        select: { id: true, visibility: true, ownerId: true },
      });
      if (!project) return null;
      return {
        projectId: project.id,
        visibility: project.visibility,
        ownerId: project.ownerId,
        role: EffectiveRole.NONE,
      };
    }

    const project = await this.prismaService.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        visibility: true,
        ownerId: true,
        members: { where: { userId }, select: { role: true } },
        workspace: { select: { members: { where: { userId }, select: { role: true } } } },
      },
    });
    if (!project) return null;

    let role: EffectiveRole = EffectiveRole.NONE;
    if (project.ownerId === userId) {
      role = EffectiveRole.OWNER;
    } else {
      const wsRole = project.workspace?.members[0]?.role;
      if (wsRole) role = this.higher(role, wsRole);
      const projRole = project.members[0]?.role;
      if (projRole) role = this.higher(role, projRole);
    }

    return {
      projectId: project.id,
      visibility: project.visibility,
      ownerId: project.ownerId,
      role,
    };
  }

  // Users with access to the project (owner + project members + workspace members) — used to validate @mention targets.
  async listMemberUserIds(projectId: string): Promise<Set<string>> {
    const project = await this.prismaService.project.findUnique({
      where: { id: projectId },
      select: {
        ownerId: true,
        members: { select: { userId: true } },
        workspace: { select: { members: { select: { userId: true } } } },
      },
    });
    const ids = new Set<string>();
    if (!project) return ids;
    if (project.ownerId) ids.add(project.ownerId);
    for (const member of project.members) ids.add(member.userId);
    for (const member of project.workspace?.members ?? []) ids.add(member.userId);
    return ids;
  }

  canView(access: ProjectAccess): boolean {
    return access.visibility === 'PUBLIC' || RANK[access.role] >= RANK.COMMENTER;
  }

  canComment(access: ProjectAccess): boolean {
    return this.canView(access);
  }

  canEdit(access: ProjectAccess): boolean {
    return RANK[access.role] >= RANK.EDITOR;
  }

  isOwner(access: ProjectAccess): boolean {
    return access.role === EffectiveRole.OWNER;
  }

  async resolveOrThrow(
    projectId: string,
    userId: string | undefined,
    can: (a: ProjectAccess) => boolean,
    errors: { notFound: unknown; forbidden: unknown },
  ): Promise<ProjectAccess> {
    const access = await this.resolve(projectId, userId);
    if (!access) throw errors.notFound;
    if (!can(access)) throw errors.forbidden;
    return access;
  }
}
