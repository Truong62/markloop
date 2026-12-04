import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

export interface ChunkSessionRecord {
  projectId: string;
  bytes: number;
  createdAt: Date;
  chunkCount: number;
}

@Injectable()
export class McpChunkRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createSession(projectId: string): Promise<string> {
    const session = await this.prisma.mcpChunkSession.create({ data: { projectId }, select: { id: true } });
    return session.id;
  }

  async findSession(id: string): Promise<ChunkSessionRecord | null> {
    const session = await this.prisma.mcpChunkSession.findUnique({
      where: { id },
      select: { projectId: true, bytes: true, createdAt: true, _count: { select: { chunks: true } } },
    });
    if (!session) return null;
    return {
      projectId: session.projectId,
      bytes: session.bytes,
      createdAt: session.createdAt,
      chunkCount: session._count.chunks,
    };
  }

  async appendChunk(sessionId: string, seq: number, content: string, bytes: number): Promise<void> {
    await this.prisma.mcpChunkSession.update({
      where: { id: sessionId },
      data: { bytes: { increment: bytes }, chunks: { create: { seq, content } } },
    });
  }

  async findChunkContents(sessionId: string): Promise<string[]> {
    const chunks = await this.prisma.mcpChunk.findMany({
      where: { sessionId },
      orderBy: { seq: 'asc' },
      select: { content: true },
    });
    return chunks.map((chunk) => chunk.content);
  }

  async deleteSession(id: string): Promise<void> {
    await this.prisma.mcpChunkSession.deleteMany({ where: { id } });
  }
}
