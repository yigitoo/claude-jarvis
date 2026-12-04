import { systemClock, type Clock } from "../util/clock.js";

const GC_THRESHOLD_KEYS = 1000;
const MS_PER_SECOND = 1000;

/** Sliding-window rate limiter keyed by an arbitrary string (usually client IP). */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private readonly clock: Clock = systemClock,
  ) {}

  private recent(key: string, t: number): number[] {
    return (this.hits.get(key) ?? []).filter((x) => x > t - this.windowMs);
  }

  /** Records a hit; returns false when the key is over its limit. */
  hit(key: string): boolean {
    const t = this.clock.now();
    const arr = this.recent(key, t);
    const allowed = arr.length < this.limit;
    if (allowed) arr.push(t);
    this.hits.set(key, arr);
    this.gc(t);
    return allowed;
  }

  /** True if the key is currently over its limit (does not record a hit). */
  blocked(key: string): boolean {
    return this.recent(key, this.clock.now()).length >= this.limit;
  }

  retryAfterSeconds(key: string): number {
    const t = this.clock.now();
    const arr = this.recent(key, t);
    if (arr.length === 0) return 0;
    return Math.max(1, Math.ceil((Math.min(...arr) + this.windowMs - t) / MS_PER_SECOND));
  }

  private gc(t: number): void {
    if (this.hits.size < GC_THRESHOLD_KEYS) return;
    for (const [k, v] of this.hits) if (v.every((x) => x <= t - this.windowMs)) this.hits.delete(k);
  }
}
