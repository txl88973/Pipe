const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_SIZE = 200;

export class EventDeduper {
  private readonly ttlMs: number;
  private readonly maxSize: number;
  private readonly seen = new Map<string, number>();

  constructor(options?: { ttlMs?: number; maxSize?: number }) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
    this.maxSize = options?.maxSize ?? DEFAULT_MAX_SIZE;
  }

  hasSeen(eventId: string) {
    const now = Date.now();
    this.cleanup(now);

    if (this.seen.has(eventId)) {
      return true;
    }

    this.seen.set(eventId, now);
    this.trimToMaxSize();
    return false;
  }

  clear() {
    this.seen.clear();
  }

  private cleanup(now: number) {
    for (const [eventId, timestamp] of this.seen) {
      if (now - timestamp > this.ttlMs) {
        this.seen.delete(eventId);
      }
    }
  }

  private trimToMaxSize() {
    while (this.seen.size > this.maxSize) {
      const oldest = this.seen.keys().next().value;

      if (!oldest) {
        return;
      }

      this.seen.delete(oldest);
    }
  }
}
