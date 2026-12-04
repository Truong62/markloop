import { ChunkSessionService, MAX_TOTAL_BYTES } from './chunk-session.service';
import type { McpChunkRepository } from './mcp-chunk.repo';
import { MAX_CHUNK_BYTES } from './mcp-source.service';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const SESSION_TTL_MS = 10 * 60 * 1000;
const EXPIRED_MESSAGE = 'does not exist or has expired (idle > 10 min).';

const createChunkRepository = () => {
  const sessions = new Map<string, { projectId: string; bytes: number; createdAt: Date }>();
  const chunks: { sessionId: string; seq: number; content: string }[] = [];
  const chunksOf = (sessionId: string) => chunks.filter((chunk) => chunk.sessionId === sessionId);
  return {
    sessions,
    chunks,
    createSession: jest.fn((projectId: string) => {
      const sessionId = `session-${sessions.size + 1}`;
      sessions.set(sessionId, { projectId, bytes: 0, createdAt: new Date() });
      return Promise.resolve(sessionId);
    }),
    findSession: jest.fn((sessionId: string) => {
      const session = sessions.get(sessionId);
      return Promise.resolve(session ? { ...session, chunkCount: chunksOf(sessionId).length } : null);
    }),
    appendChunk: jest.fn((sessionId: string, seq: number, content: string, bytes: number) => {
      chunks.unshift({ sessionId, seq, content });
      sessions.get(sessionId)!.bytes += bytes;
      return Promise.resolve();
    }),
    findChunkContents: jest.fn((sessionId: string) =>
      Promise.resolve(
        chunksOf(sessionId)
          .sort((first, second) => first.seq - second.seq)
          .map((chunk) => chunk.content),
      ),
    ),
    deleteSession: jest.fn((sessionId: string) => {
      sessions.delete(sessionId);
      return Promise.resolve();
    }),
  };
};

describe('ChunkSessionService', () => {
  let repository: ReturnType<typeof createChunkRepository>;
  let service: ChunkSessionService;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    repository = createChunkRepository();
    service = new ChunkSessionService(repository as unknown as McpChunkRepository);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('assembles chunks in append order and reports the running totals', async () => {
    const sessionId = await service.start('project-1');
    expect(await service.append(sessionId, 'project-1', '<html>')).toEqual({ chunks: 1, total_bytes: 6 });
    expect(await service.append(sessionId, 'project-1', 'đ')).toEqual({ chunks: 2, total_bytes: 8 });
    expect(await service.append(sessionId, 'project-1', '</html>')).toEqual({ chunks: 3, total_bytes: 15 });
    expect(repository.chunks.map((chunk) => chunk.seq).sort()).toEqual([0, 1, 2]);
    expect(await service.assemble(sessionId, 'project-1')).toBe('<html>đ</html>');
  });

  it('keeps sessions apart', async () => {
    const first = await service.start('project-1');
    const second = await service.start('project-1');
    await service.append(first, 'project-1', 'a');
    await service.append(second, 'project-1', 'b');
    expect(await service.assemble(first, 'project-1')).toBe('a');
    expect(await service.assemble(second, 'project-1')).toBe('b');
  });

  it('rejects a chunk above the per-chunk byte limit', async () => {
    const sessionId = await service.start('project-1');
    await expect(service.append(sessionId, 'project-1', 'đ'.repeat(MAX_CHUNK_BYTES / 2 + 1))).rejects.toThrow(
      `Chunk ${MAX_CHUNK_BYTES + 2} bytes vượt ${MAX_CHUNK_BYTES}.`,
    );
    expect(await service.append(sessionId, 'project-1', 'x'.repeat(MAX_CHUNK_BYTES))).toEqual({
      chunks: 1,
      total_bytes: MAX_CHUNK_BYTES,
    });
  });

  it('rejects a chunk that would exceed the total byte limit', async () => {
    const sessionId = await service.start('project-1');
    repository.sessions.get(sessionId)!.bytes = MAX_TOTAL_BYTES - 10;
    await expect(service.append(sessionId, 'project-1', 'x'.repeat(11))).rejects.toThrow(
      `Tổng vượt ${MAX_TOTAL_BYTES} bytes.`,
    );
    expect(repository.appendChunk).not.toHaveBeenCalled();
    expect(await service.append(sessionId, 'project-1', 'x'.repeat(10))).toEqual({
      chunks: 1,
      total_bytes: MAX_TOTAL_BYTES,
    });
  });

  it('expires a session 10 minutes after it was created', async () => {
    const sessionId = await service.start('project-1');
    await service.append(sessionId, 'project-1', 'a');
    jest.setSystemTime(NOW.getTime() + SESSION_TTL_MS);
    expect(await service.assemble(sessionId, 'project-1')).toBe('a');
    jest.setSystemTime(NOW.getTime() + SESSION_TTL_MS + 1);
    await expect(service.append(sessionId, 'project-1', 'b')).rejects.toThrow(EXPIRED_MESSAGE);
    await expect(service.assemble(sessionId, 'project-1')).rejects.toThrow(EXPIRED_MESSAGE);
    await expect(service.cancel(sessionId, 'project-1')).rejects.toThrow(EXPIRED_MESSAGE);
  });

  it('rejects an unknown session with the restart hint', async () => {
    await expect(service.assemble('session-missing', 'project-1')).rejects.toMatchObject({
      message: `session_id "session-missing" ${EXPIRED_MESSAGE}`,
      hint: 'Bắt đầu lại bằng publish_chunked action:"start".',
    });
  });

  it('rejects a session that belongs to another project', async () => {
    const sessionId = await service.start('project-1');
    const wrongProject = 'session_id does not belong to this project.';
    await expect(service.append(sessionId, 'project-2', 'a')).rejects.toThrow(wrongProject);
    await expect(service.assemble(sessionId, 'project-2')).rejects.toThrow(wrongProject);
    await expect(service.cancel(sessionId, 'project-2')).rejects.toThrow(wrongProject);
    expect(repository.sessions.has(sessionId)).toBe(true);
  });

  it('cancel returns the number of chunks and removes the session', async () => {
    const sessionId = await service.start('project-1');
    await service.append(sessionId, 'project-1', 'a');
    await service.append(sessionId, 'project-1', 'b');
    expect(await service.cancel(sessionId, 'project-1')).toBe(2);
    await expect(service.cancel(sessionId, 'project-1')).rejects.toThrow(EXPIRED_MESSAGE);
  });

  it('drop removes the session without checking the project', async () => {
    const sessionId = await service.start('project-1');
    await service.drop(sessionId);
    await expect(service.assemble(sessionId, 'project-1')).rejects.toThrow(EXPIRED_MESSAGE);
  });

  it('drop never throws when the session cannot be deleted', async () => {
    repository.deleteSession.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(service.drop('session-1')).resolves.toBeUndefined();
  });
});
