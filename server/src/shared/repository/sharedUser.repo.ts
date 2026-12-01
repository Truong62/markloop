import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import type { User } from '../models/sharedUser.model';

@Injectable()
export class SharedUserRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async findUnique(where: { id: string } | { email: string }): Promise<User | null> {
    const user = await this.prismaService.user.findUnique({ where });
    return user as unknown as User | null;
  }

  async findManyByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return [];
    const users = await this.prismaService.user.findMany({ where: { id: { in: ids } } });
    return users as unknown as User[];
  }

  async findUniquePublic(
    where: { id: string } | { email: string },
  ): Promise<Omit<User, 'password' | 'totpSecret'> | null> {
    const user = await this.prismaService.user.findUnique({
      where,
      omit: { password: true, totpSecret: true },
    });
    return user as unknown as Omit<User, 'password' | 'totpSecret'> | null;
  }

  async findUniqueWithRole(
    where: { id: string } | { email: string },
  ): Promise<(User & { role: { name: string } }) | null> {
    const user = await this.prismaService.user.findUnique({
      where,
      include: { role: { select: { name: true } } },
    });
    return user as unknown as (User & { role: { name: string } }) | null;
  }
}
