import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottleHitRepository } from '../repository/throttle-hit.repo';

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

const MS_PER_SECOND = 1000;

@Injectable()
export class PostgresThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly throttleHitRepository: ThrottleHitRepository) {}

  async increment(key: string, ttl: number, limit: number): Promise<ThrottlerStorageRecord> {
    const now = new Date();
    const windowExpiresAt = new Date(now.getTime() + ttl);
    const { hits, expiresAt } = await this.throttleHitRepository.incrementHit(key, now, windowExpiresAt);

    const timeToExpire = Math.ceil((expiresAt.getTime() - now.getTime()) / MS_PER_SECOND);
    const isBlocked = hits > limit;
    return { totalHits: hits, timeToExpire, isBlocked, timeToBlockExpire: isBlocked ? timeToExpire : 0 };
  }
}
