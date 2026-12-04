import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AccessRepository {
  constructor(private readonly prismaService: PrismaService) {}

  findProjectForGuest(projectId: string) {
    return this.prismaService.project.findUnique({
      where: { id: projectId },
      select: { id: true, visibility: true, ownerId: true },
    });
  }

  findProjectWithRolesOfUser(projectId: string, userId: string) {
    return this.prismaService.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        visibility: true,
        ownerId: true,
        members: { where: { userId }, select: { role: true } },
        workspace: { select: { members: { where: { userId }, select: { role: true } } } },
      },
    });
  }

  findProjectWithMemberUserIds(projectId: string) {
    return this.prismaService.project.findUnique({
      where: { id: projectId },
      select: {
        ownerId: true,
        members: { select: { userId: true } },
        workspace: { select: { members: { select: { userId: true } } } },
      },
    });
  }
}
