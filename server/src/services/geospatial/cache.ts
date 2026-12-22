interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Lightweight in-memory TTL cache with in-flight promise deduplication
 * so identical concurrent lookups only hit the external provider once.
 */
export class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inflight = new Map<string, Promise<T>>();
  private readonly defaultTtlMs: number;
  private readonly now: () => number;

  constructor(defaultTtlMs: number, now: () => number = () => Date.now()) {
    this.defaultTtlMs = defaultTtlMs;
    this.now = now;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number = this.defaultTtlMs): void {
    this.store.set(key, {
      value,
      expiresAt: this.now() + ttlMs,
    });
  }

  async getOrFetch(
    key: string,
    fetcher: () => Promise<T>,
    ttlMs: number = this.defaultTtlMs
  ): Promise<{ value: T; cached: boolean }> {
    const cachedValue = this.get(key);
    if (cachedValue !== undefined) {
      return { value: cachedValue, cached: true };
    }

    const existingPromise = this.inflight.get(key);
    if (existingPromise) {
      const value = await existingPromise;
      return { value, cached: true };
    }

    const promise = fetcher()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    const value = await promise;
    return { value, cached: false };
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }
}
