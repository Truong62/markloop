import { Injectable, Logger } from '@nestjs/common';
import { formatErrorMessage } from './mcp-text';
import { McpWatchLeaseRepository } from './mcp-watch-lease.repo';

export const WATCH_MAX_WAIT_SECONDS = 50;
const WATCH_LEASE_GRACE_SECONDS = 30;
const MILLISECONDS_PER_SECOND = 1000;
const WATCH_LEASE_TTL_MS = (WATCH_MAX_WAIT_SECONDS + WATCH_LEASE_GRACE_SECONDS) * MILLISECONDS_PER_SECOND;

@Injectable()
export class WatchSessionService {
  private readonly logger = new Logger(WatchSessionService.name);

  constructor(private readonly watchLeaseRepo: McpWatchLeaseRepository) {}

  async tryAcquire(entityKey: string, limit: number | null): Promise<string | null> {
    const now = Date.now();
    const isFull =
      limit !== null && (await this.watchLeaseRepo.countActive(entityKey, new Date(now))) >= limit;
    if (isFull) return null;
    return this.watchLeaseRepo.create(entityKey, new Date(now + WATCH_LEASE_TTL_MS));
  }

  async release(leaseId: string): Promise<void> {
    try {
      await this.watchLeaseRepo.deleteById(leaseId);
    } catch (error) {
      this.logger.warn(`release failed for watch lease ${leaseId}: ${formatErrorMessage(error)}`);
    }
  }
}
