import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class McpWatchLeaseRepository {
  constructor(private readonly prisma: PrismaService) {}

  countActive(entityKey: string, now: Date): Promise<number> {
    return this.prisma.mcpWatchLease.count({ where: { entityKey, expiresAt: { gt: now } } });
  }

  async create(entityKey: string, expiresAt: Date): Promise<string> {
    const lease = await this.prisma.mcpWatchLease.create({
      data: { entityKey, expiresAt },
      select: { id: true },
    });
    return lease.id;
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.mcpWatchLease.deleteMany({ where: { id } });
  }
}
