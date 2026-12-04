import type { ThrottlerStorage } from '@nestjs/throttler';
import { PostgresThrottlerStorage } from './postgres-throttler-storage.service';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const TTL_MS = 60_000;
const LIMIT = 5;
const BLOCK_DURATION_MS = TTL_MS;
const THROTTLER_NAME = 'default';

describe('PostgresThrottlerStorage', () => {
  const throttleHitRepository = { incrementHit: jest.fn() };
  const storage: ThrottlerStorage = new PostgresThrottlerStorage(throttleHitRepository as never);
  const increment = () => storage.increment('login-key', TTL_MS, LIMIT, BLOCK_DURATION_MS, THROTTLER_NAME);

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
    throttleHitRepository.incrementHit.mockReset();
  });

  afterEach(() => jest.useRealTimers());

  it('opens a window of ttl milliseconds for the key', async () => {
    throttleHitRepository.incrementHit.mockResolvedValue({
      hits: 1,
      expiresAt: new Date(NOW.getTime() + TTL_MS),
    });

    await expect(increment()).resolves.toEqual({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    expect(throttleHitRepository.incrementHit).toHaveBeenCalledWith(
      'login-key',
      NOW,
      new Date(NOW.getTime() + TTL_MS),
    );
  });

  it('does not block the hit that reaches the limit', async () => {
    throttleHitRepository.incrementHit.mockResolvedValue({
      hits: LIMIT,
      expiresAt: new Date(NOW.getTime() + 20_000),
    });

    await expect(increment()).resolves.toMatchObject({ totalHits: LIMIT, isBlocked: false });
  });

  it('blocks hits over the limit until the stored window expires', async () => {
    throttleHitRepository.incrementHit.mockResolvedValue({
      hits: LIMIT + 1,
      expiresAt: new Date(NOW.getTime() + 12_400),
    });

    await expect(increment()).resolves.toEqual({
      totalHits: LIMIT + 1,
      timeToExpire: 13,
      isBlocked: true,
      timeToBlockExpire: 13,
    });
  });
});
