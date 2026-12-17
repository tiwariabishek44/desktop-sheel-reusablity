type CacheEntry<T> = { value: T; expiresAt: number };

/**
 * A small, isolate-local cache for successful server-side checks. It has no
 * browser-visible state, never stores failures, and bounds both lifetime and
 * cardinality. A cold isolate safely falls back to the authoritative lookup.
 */
export class PositiveResultCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T | null>>();

  constructor(
    private readonly ttlMilliseconds: number,
    private readonly maximumEntries = 512,
    private readonly now: () => number = Date.now,
  ) {}

  async get(key: string, load: () => Promise<T | null>): Promise<T | null> {
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > this.now()) return cached.value;
    if (cached) this.entries.delete(key);

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const request = (async () => {
      const value = await load();
      if (value !== null) this.put(key, value);
      return value;
    })();
    this.inFlight.set(key, request);
    try {
      return await request;
    } finally {
      if (this.inFlight.get(key) === request) this.inFlight.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  private put(key: string, value: T): void {
    const now = this.now();
    for (const [candidate, entry] of Array.from(this.entries.entries())) {
      if (entry.expiresAt <= now) this.entries.delete(candidate);
    }
    while (this.entries.size >= this.maximumEntries) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (!oldest) break;
      this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expiresAt: now + this.ttlMilliseconds });
  }
}
