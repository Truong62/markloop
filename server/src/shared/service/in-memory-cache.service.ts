import { Injectable } from '@nestjs/common';

type Entry<T> = { value: T; expiresAt: number };

// Process-local TTL cache for read-heavy, staleness-tolerant data (e.g. admin
// analytics). Single-node only — with horizontal scaling each instance keeps its
// own copy; swap for a shared store (Redis) if that becomes a problem.
@Injectable()
export class InMemoryCacheService {
  private readonly store = new Map<string, Entry<unknown>>();
  // In-flight factories so concurrent misses on the same key run it once.
  private readonly inflight = new Map<string, Promise<unknown>>();

  // Keep `key` drawn from a BOUNDED set (fixed names / enum params). Entries only
  // expire lazily on read, so keying by unbounded input (userId, free-form query)
  // would grow `store` without limit — add active eviction before doing that.
  async getOrSet<T>(key: string, ttlMs: number, factory: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const hit = this.store.get(key) as Entry<T> | undefined;
    if (hit && hit.expiresAt > now) return hit.value;

    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    const promise = factory()
      .then((value) => {
        this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      })
      .finally(() => this.inflight.delete(key));

    this.inflight.set(key, promise);
    return promise;
  }

  // Drop every entry whose key starts with prefix (call after a relevant mutation).
  invalidate(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }
}
