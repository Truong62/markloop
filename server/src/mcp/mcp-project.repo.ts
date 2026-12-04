import { Injectable } from '@nestjs/common';
import type { Prisma, Project } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

export type ProjectRecencyField = 'createdAt' | 'updatedAt';

const memberAccessWhere = (memberUserId: string | null): Prisma.ProjectWhereInput =>
  memberUserId === null
    ? {}
    : {
        OR: [
          { ownerId: memberUserId },
          { members: { some: { userId: memberUserId } } },
          { workspace: { members: { some: { userId: memberUserId } } } },
        ],
      };

@Injectable()
export class McpProjectRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllNewestFirst(): Promise<Project[]> {
    return this.prisma.project.findMany({ orderBy: { createdAt: 'desc' } });
  }

  findById(id: string): Promise<Project | null> {
    return this.prisma.project.findUnique({ where: { id } });
  }

  findAccessibleById(id: string, memberUserId: string | null): Promise<Project | null> {
    return this.prisma.project.findFirst({ where: { AND: [memberAccessWhere(memberUserId), { id }] } });
  }

  findAccessibleBySlug(slug: string, memberUserId: string | null): Promise<Project | null> {
    return this.prisma.project.findFirst({ where: { AND: [memberAccessWhere(memberUserId), { slug }] } });
  }

  findAccessibleByName(
    name: string,
    memberUserId: string | null,
    newestBy: ProjectRecencyField,
  ): Promise<Project | null> {
    return this.prisma.project.findFirst({
      where: { AND: [memberAccessWhere(memberUserId), { name: { equals: name, mode: 'insensitive' } }] },
      orderBy: newestBy === 'createdAt' ? { createdAt: 'desc' } : { updatedAt: 'desc' },
    });
  }

  touchMcpSeen(id: string, seenAt: Date): Promise<Project> {
    return this.prisma.project.update({ where: { id }, data: { mcpSeenAt: seenAt } });
  }

  updateOwner(id: string, ownerId: string): Promise<Project> {
    return this.prisma.project.update({ where: { id }, data: { ownerId } });
  }
}
