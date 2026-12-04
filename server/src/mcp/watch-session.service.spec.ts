import type { McpWatchLeaseRepository } from './mcp-watch-lease.repo';
import { WatchSessionService } from './watch-session.service';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const LEASE_TTL_MS = 80_000;

const createLeaseRepository = () => {
  const leases = new Map<string, { entityKey: string; expiresAt: Date }>();
  return {
    leases,
    countActive: jest.fn((entityKey: string, now: Date) =>
      Promise.resolve(
        [...leases.values()].filter((lease) => lease.entityKey === entityKey && lease.expiresAt > now).length,
      ),
    ),
    create: jest.fn((entityKey: string, expiresAt: Date) => {
      const leaseId = `lease-${leases.size + 1}`;
      leases.set(leaseId, { entityKey, expiresAt });
      return Promise.resolve(leaseId);
    }),
    deleteById: jest.fn((leaseId: string) => {
      leases.delete(leaseId);
      return Promise.resolve();
    }),
  };
};

describe('WatchSessionService', () => {
  let repository: ReturnType<typeof createLeaseRepository>;
  let service: WatchSessionService;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    repository = createLeaseRepository();
    service = new WatchSessionService(repository as unknown as McpWatchLeaseRepository);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('acquires up to the limit and rejects beyond it', async () => {
    expect(await service.tryAcquire('entity-a', 2)).toBe('lease-1');
    expect(await service.tryAcquire('entity-a', 2)).toBe('lease-2');
    expect(await service.tryAcquire('entity-a', 2)).toBeNull();
    expect(repository.leases.size).toBe(2);
  });

  it('a lease expires at the maximum wait plus 30 seconds', async () => {
    await service.tryAcquire('entity-a', 1);
    expect(repository.create).toHaveBeenCalledWith('entity-a', new Date(NOW.getTime() + LEASE_TTL_MS));
  });

  it('ignores expired leases when counting seats', async () => {
    await service.tryAcquire('entity-a', 1);
    jest.setSystemTime(NOW.getTime() + LEASE_TTL_MS - 1);
    expect(await service.tryAcquire('entity-a', 1)).toBeNull();
    jest.setSystemTime(NOW.getTime() + LEASE_TTL_MS);
    expect(await service.tryAcquire('entity-a', 1)).toBe('lease-2');
  });

  it('release frees a seat for reacquisition', async () => {
    const leaseId = await service.tryAcquire('entity-a', 1);
    expect(await service.tryAcquire('entity-a', 1)).toBeNull();
    await service.release(leaseId!);
    expect(repository.leases.size).toBe(0);
    expect(await service.tryAcquire('entity-a', 1)).not.toBeNull();
  });

  it('null limit means unlimited sessions that still hold a lease', async () => {
    for (let index = 0; index < 100; index++) {
      expect(await service.tryAcquire('entity-a', null)).not.toBeNull();
    }
    expect(repository.leases.size).toBe(100);
    expect(repository.countActive).not.toHaveBeenCalled();
  });

  it('counts entities independently', async () => {
    expect(await service.tryAcquire('entity-a', 1)).not.toBeNull();
    expect(await service.tryAcquire('entity-b', 1)).not.toBeNull();
    expect(await service.tryAcquire('entity-a', 1)).toBeNull();
  });

  it('release of an unknown lease is a no-op', async () => {
    await service.release('lease-missing');
    expect(await service.tryAcquire('entity-a', 1)).not.toBeNull();
  });

  it('release never throws when the lease cannot be deleted', async () => {
    repository.deleteById.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(service.release('lease-1')).resolves.toBeUndefined();
  });
});
