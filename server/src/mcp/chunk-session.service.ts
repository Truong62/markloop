import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { MAX_CHUNK_BYTES } from './mcp-source.service';
import { SourceGuardError } from './mcp.error';

export const MAX_TOTAL_BYTES = 5_000_000;
const CHUNK_SESSION_TTL_MS = 10 * 60 * 1000;
const CHUNK_SWEEP_INTERVAL_MS = 60 * 1000;

interface ChunkSession {
  projectId: string;
  parts: string[];
  bytes: number;
  createdAt: number;
}

@Injectable()
export class ChunkSessionService implements OnModuleDestroy {
  private readonly sessions = new Map<string, ChunkSession>();
  private readonly sweepTimer: ReturnType<typeof setInterval>;

  constructor() {
    this.sweepTimer = setInterval(() => this.sweepExpiredSessions(), CHUNK_SWEEP_INTERVAL_MS);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.sweepTimer);
  }

  start(projectId: string): string {
    const sessionId = randomUUID();
    this.sessions.set(sessionId, { projectId, parts: [], bytes: 0, createdAt: Date.now() });
    return sessionId;
  }

  append(sessionId: string, projectId: string, chunk: string): { chunks: number; total_bytes: number } {
    const session = this.getSession(sessionId, projectId);
    const size = Buffer.byteLength(chunk, 'utf-8');
    if (size > MAX_CHUNK_BYTES) throw new SourceGuardError(`Chunk ${size} bytes vượt ${MAX_CHUNK_BYTES}.`);
    if (session.bytes + size > MAX_TOTAL_BYTES) {
      throw new SourceGuardError(`Tổng vượt ${MAX_TOTAL_BYTES} bytes.`);
    }
    session.parts.push(chunk);
    session.bytes += size;
    return { chunks: session.parts.length, total_bytes: session.bytes };
  }

  assemble(sessionId: string, projectId: string): string {
    return this.getSession(sessionId, projectId).parts.join('');
  }

  cancel(sessionId: string, projectId: string): number {
    const partCount = this.getSession(sessionId, projectId).parts.length;
    this.sessions.delete(sessionId);
    return partCount;
  }

  drop(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  private getSession(sessionId: string, projectId: string): ChunkSession {
    const session = this.sessions.get(sessionId);
    if (!session) {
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

  private sweepExpiredSessions(): void {
    const cutoff = Date.now() - CHUNK_SESSION_TTL_MS;
    for (const [sessionId, session] of this.sessions) {
      if (session.createdAt < cutoff) this.sessions.delete(sessionId);
    }
  }
}
