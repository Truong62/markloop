import { Injectable } from '@nestjs/common';

// In-memory count of active watch_feedback long-polls per billing entity. Deliberately NOT the usageCounter
// table: a crashed instance would leak a persisted count forever, while in-memory state dies with the polls.
@Injectable()
export class WatchSessionService {
  private readonly activeByEntity = new Map<string, number>();

  tryAcquire(entityId: string, limit: number | null): boolean {
    const active = this.activeByEntity.get(entityId) ?? 0;
    if (limit !== null && active >= limit) return false;
    this.activeByEntity.set(entityId, active + 1);
    return true;
  }

  release(entityId: string): void {
    const active = this.activeByEntity.get(entityId) ?? 0;
    if (active <= 1) this.activeByEntity.delete(entityId);
    else this.activeByEntity.set(entityId, active - 1);
  }

  activeCount(entityId: string): number {
    return this.activeByEntity.get(entityId) ?? 0;
  }
}
