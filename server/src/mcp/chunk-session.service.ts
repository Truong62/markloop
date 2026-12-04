import { Injectable, Logger } from '@nestjs/common';
import { type ChunkSessionRecord, McpChunkRepository } from './mcp-chunk.repo';
import { MAX_CHUNK_BYTES } from './mcp-source.service';
import { formatErrorMessage } from './mcp-text';
import { SourceGuardError } from './mcp.error';

export const MAX_TOTAL_BYTES = 5_000_000;
const CHUNK_SESSION_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class ChunkSessionService {
  private readonly logger = new Logger(ChunkSessionService.name);

  constructor(private readonly chunkRepo: McpChunkRepository) {}

  start(projectId: string): Promise<string> {
    return this.chunkRepo.createSession(projectId);
  }

  async append(
    sessionId: string,
    projectId: string,
    chunk: string,
  ): Promise<{ chunks: number; total_bytes: number }> {
    const session = await this.getSession(sessionId, projectId);
    const size = Buffer.byteLength(chunk, 'utf-8');
    if (size > MAX_CHUNK_BYTES) throw new SourceGuardError(`Chunk ${size} bytes vượt ${MAX_CHUNK_BYTES}.`);
    if (session.bytes + size > MAX_TOTAL_BYTES) {
      throw new SourceGuardError(`Tổng vượt ${MAX_TOTAL_BYTES} bytes.`);
    }
    await this.chunkRepo.appendChunk(sessionId, session.chunkCount, chunk, size);
    return { chunks: session.chunkCount + 1, total_bytes: session.bytes + size };
  }

  async assemble(sessionId: string, projectId: string): Promise<string> {
    await this.getSession(sessionId, projectId);
    const contents = await this.chunkRepo.findChunkContents(sessionId);
    return contents.join('');
  }

  async cancel(sessionId: string, projectId: string): Promise<number> {
    const session = await this.getSession(sessionId, projectId);
    await this.chunkRepo.deleteSession(sessionId);
    return session.chunkCount;
  }

  async drop(sessionId: string): Promise<void> {
    try {
      await this.chunkRepo.deleteSession(sessionId);
    } catch (error) {
      this.logger.warn(`drop failed for chunk session ${sessionId}: ${formatErrorMessage(error)}`);
    }
  }

  private async getSession(sessionId: string, projectId: string): Promise<ChunkSessionRecord> {
    const session = await this.chunkRepo.findSession(sessionId);
    if (!session || session.createdAt.getTime() < Date.now() - CHUNK_SESSION_TTL_MS) {
      throw new SourceGuardError(
        `session_id "${sessionId}" does not exist or has expired (idle > 10 min).`,
        'Bắt đầu lại bằng publish_chunked action:"start".',
      );
    }
    if (session.projectId !== projectId) {
      throw new SourceGuardError('session_id does not belong to this project.');
    }
    return session;
  }
}
