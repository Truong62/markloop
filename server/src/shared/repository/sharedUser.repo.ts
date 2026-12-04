import { Injectable } from '@nestjs/common';
import type { User as UserRow } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import type { OnboardingData, User } from '../models/sharedUser.model';

function toUser<Row extends UserRow>(row: Row): Omit<Row, 'onboarding'> & Pick<User, 'onboarding'> {
  return { ...row, onboarding: row.onboarding as OnboardingData | null };
}

@Injectable()
export class SharedUserRepository {
  constructor(private readonly prismaService: PrismaService) {}

  async findUnique(where: { id: string } | { email: string }): Promise<User | null> {
    const user = await this.prismaService.user.findUnique({ where });
    return user && toUser(user);
  }

  async findManyByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return [];
    const users = await this.prismaService.user.findMany({ where: { id: { in: ids } } });
    return users.map(toUser);
  }

  async findUniqueWithRole(
    where: { id: string } | { email: string },
  ): Promise<(User & { role: { name: string } }) | null> {
    const user = await this.prismaService.user.findUnique({
      where,
      include: { role: { select: { name: true } } },
    });
    return user && toUser(user);
  }
}
