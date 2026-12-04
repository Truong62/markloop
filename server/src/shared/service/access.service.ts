import { Injectable } from '@nestjs/common';
import { AccessRepository } from '../repository/access.repo';

export const EffectiveRole = {
  NONE: 'NONE',
  COMMENTER: 'COMMENTER',
  EDITOR: 'EDITOR',
  OWNER: 'OWNER',
} as const;
export type EffectiveRole = (typeof EffectiveRole)[keyof typeof EffectiveRole];

const ROLE_RANK: Record<EffectiveRole, number> = {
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
  constructor(private readonly accessRepository: AccessRepository) {}

  private higherRole(current: EffectiveRole, candidate: EffectiveRole): EffectiveRole {
    return ROLE_RANK[current] >= ROLE_RANK[candidate] ? current : candidate;
  }

  async resolve(projectId: string, userId?: string): Promise<ProjectAccess | null> {
    if (!userId) {
      const project = await this.accessRepository.findProjectForGuest(projectId);
      if (!project) return null;
      return {
        projectId: project.id,
        visibility: project.visibility,
        ownerId: project.ownerId,
        role: EffectiveRole.NONE,
      };
    }

    const project = await this.accessRepository.findProjectWithRolesOfUser(projectId, userId);
    if (!project) return null;

    let role: EffectiveRole = EffectiveRole.NONE;
    if (project.ownerId === userId) {
      role = EffectiveRole.OWNER;
    } else {
      const workspaceRole = project.workspace?.members[0]?.role;
      if (workspaceRole) role = this.higherRole(role, workspaceRole);
      const projectRole = project.members[0]?.role;
      if (projectRole) role = this.higherRole(role, projectRole);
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
    const project = await this.accessRepository.findProjectWithMemberUserIds(projectId);
    const ids = new Set<string>();
    if (!project) return ids;
    if (project.ownerId) ids.add(project.ownerId);
    for (const member of project.members) ids.add(member.userId);
    for (const member of project.workspace?.members ?? []) ids.add(member.userId);
    return ids;
  }

  canView(access: ProjectAccess): boolean {
    return access.visibility === 'PUBLIC' || ROLE_RANK[access.role] >= ROLE_RANK.COMMENTER;
  }

  canComment(access: ProjectAccess): boolean {
    return this.canView(access);
  }

  canEdit(access: ProjectAccess): boolean {
    return ROLE_RANK[access.role] >= ROLE_RANK.EDITOR;
  }

  isOwner(access: ProjectAccess): boolean {
    return access.role === EffectiveRole.OWNER;
  }

  async resolveOrThrow(
    projectId: string,
    userId: string | undefined,
    isAllowed: (access: ProjectAccess) => boolean,
    errors: { notFound: unknown; forbidden: unknown },
  ): Promise<ProjectAccess> {
    const access = await this.resolve(projectId, userId);
    if (!access) throw errors.notFound;
    if (!isAllowed(access)) throw errors.forbidden;
    return access;
  }
}
