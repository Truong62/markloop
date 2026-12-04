import { Injectable } from '@nestjs/common';
import type { Prisma, UserStatus } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { toSkipTake } from './admin-pagination';
import type { AdminUpdateUserDTO, AdminUserListQueryDTO } from './admin.dto';

const adminUserSelect = {
  id: true,
  email: true,
  name: true,
  avatar: true,
  status: true,
  roleId: true,
  role: { select: { name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

const adminUserDetailSelect = {
  ...adminUserSelect,
  _count: {
    select: {
      ownedProjects: true,
      ownedWorkspaces: true,
      pins: true,
      pinComments: true,
      apiKeys: true,
    },
  },
  subscription: { select: { tier: true, status: true } },
} satisfies Prisma.UserSelect;

export const adminOwnerSelect = { id: true, email: true, name: true } satisfies Prisma.UserSelect;

export type AdminUserRow = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;
export type AdminUserDetailRow = Prisma.UserGetPayload<{ select: typeof adminUserDetailSelect }>;

@Injectable()
export class AdminUserRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: AdminUserListQueryDTO): Promise<{ rows: AdminUserRow[]; total: number }> {
    const where: Prisma.UserWhereInput = {
      ...(params.status ? { status: params.status as UserStatus } : {}),
      ...(params.roleId ? { roleId: params.roleId } : {}),
      ...(params.query
        ? {
            OR: [
              { email: { contains: params.query, mode: 'insensitive' } },
              { name: { contains: params.query, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prismaService.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir },
        ...toSkipTake(params),
      }),
      this.prismaService.user.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminUserDetailRow | null> {
    return this.prismaService.user.findUnique({ where: { id }, select: adminUserDetailSelect });
  }

  findNamesByIds(ids: string[]): Promise<{ id: string; name: string }[]> {
    return this.prismaService.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
  }

  findNamesAndEmailsByIds(ids: string[]): Promise<{ id: string; name: string; email: string }[]> {
    return this.prismaService.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, email: true },
    });
  }

  update(id: string, data: AdminUpdateUserDTO): Promise<AdminUserRow> {
    return this.prismaService.user.update({ where: { id }, data, select: adminUserSelect });
  }

  delete(id: string): Promise<{ id: string }> {
    return this.prismaService.user.delete({ where: { id }, select: { id: true } });
  }

  findOwnedWorkspaces(userId: string): Promise<{ id: string; name: string }[]> {
    return this.prismaService.workspace.findMany({
      where: { ownerId: userId },
      select: { id: true, name: true },
    });
  }

  async findActiveDeviceId(userId: string): Promise<string | null> {
    const device = await this.prismaService.device.findFirst({
      where: { userId, isActive: true },
      select: { id: true },
      orderBy: { lastActive: 'desc' },
    });
    return device?.id ?? null;
  }

  async findLastSeen(userId: string): Promise<Date | null> {
    const device = await this.prismaService.device.findFirst({
      where: { userId },
      select: { lastActive: true },
      orderBy: { lastActive: 'desc' },
    });
    return device?.lastActive ?? null;
  }
}
