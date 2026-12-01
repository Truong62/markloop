import { Injectable } from '@nestjs/common';
import type { ApiKey, Project } from 'generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { ApiKeyScope } from 'src/shared/constants/apikey.constants';

@Injectable()
export class ApiKeyRepository {
  constructor(private readonly prismaService: PrismaService) {}

  findProject(id: string): Promise<Project | null> {
    return this.prismaService.project.findUnique({ where: { id } });
  }

  create(data: {
    hash: string;
    prefix: string;
    label?: string;
    scope: ApiKeyScope;
    projectId?: string;
    ownerId: string;
    isGateway?: boolean;
  }): Promise<ApiKey> {
    return this.prismaService.apiKey.create({ data });
  }

  findManyByOwner(ownerId: string): Promise<ApiKey[]> {
    return this.prismaService.apiKey.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  // User's MCP gateway key (scope OWNER, isGateway). One per user — findFirst suffices.
  findGateway(ownerId: string): Promise<ApiKey | null> {
    return this.prismaService.apiKey.findFirst({
      where: { ownerId, isGateway: true },
    });
  }

  // Rotate gateway key in place: swap hash+prefix (old key dies), KEEP usage counters.
  rotate(id: string, hash: string, prefix: string): Promise<ApiKey> {
    return this.prismaService.apiKey.update({
      where: { id },
      data: { hash, prefix, lastUsedAt: null },
    });
  }

  // Record usage after each tool call (fire-and-forget from MCP). Errors ignored at caller.
  recordUsage(id: string, bytes: number): Promise<ApiKey> {
    return this.prismaService.apiKey.update({
      where: { id },
      data: {
        toolCalls: { increment: 1 },
        bytesProcessed: { increment: BigInt(Math.max(0, Math.round(bytes))) },
        lastUsedAt: new Date(),
      },
    });
  }

  // An "agent" of a project = a key that can operate on it: project-scoped matching the project,
  // or owner-scoped of the project owner (the owner's personal key works across all their projects).
  findAgentsForProject(projectId: string, projectOwnerId: string | null): Promise<ApiKey[]> {
    return this.prismaService.apiKey.findMany({
      where: {
        OR: [
          { scope: ApiKeyScope.PROJECT, projectId },
          ...(projectOwnerId ? [{ scope: ApiKeyScope.OWNER, ownerId: projectOwnerId }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findByHash(hash: string): Promise<ApiKey | null> {
    return this.prismaService.apiKey.findUnique({ where: { hash } });
  }

  findById(id: string): Promise<ApiKey | null> {
    return this.prismaService.apiKey.findUnique({ where: { id } });
  }

  delete(id: string): Promise<ApiKey> {
    return this.prismaService.apiKey.delete({ where: { id } });
  }

  touch(id: string): Promise<ApiKey> {
    return this.prismaService.apiKey.update({
      where: { id },
      data: { lastUsedAt: new Date() },
    });
  }
}
