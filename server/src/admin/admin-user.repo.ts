import { Injectable } from '@nestjs/common';
import type { Prisma, UserStatus } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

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

export type AdminUserRow = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;
export type AdminUserDetailRow = Prisma.UserGetPayload<{ select: typeof adminUserDetailSelect }>;

@Injectable()
export class AdminUserRepo {
  constructor(private readonly prismaService: PrismaService) {}

  async findMany(params: {
    query?: string;
    status?: string;
    roleId?: string;
    page: number;
    pageSize: number;
    sortBy?: 'createdAt' | 'email' | 'name' | 'status';
    sortDir?: 'asc' | 'desc';
  }): Promise<{ rows: AdminUserRow[]; total: number }> {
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
        orderBy: { [params.sortBy ?? 'createdAt']: params.sortDir ?? 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prismaService.user.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string): Promise<AdminUserDetailRow | null> {
    return this.prismaService.user.findUnique({ where: { id }, select: adminUserDetailSelect });
  }

  update(id: string, data: { status?: UserStatus; roleId?: string }): Promise<AdminUserRow> {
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

  findActiveDeviceId(userId: string): Promise<{ id: string } | null> {
    return this.prismaService.device.findFirst({
      where: { userId, isActive: true },
      select: { id: true },
      orderBy: { lastActive: 'desc' },
    });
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
