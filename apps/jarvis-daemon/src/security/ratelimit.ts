/**
 * Sliding-window rate limiter keyed by an arbitrary string (usually client IP).
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a hit; returns false when the key is over its limit. */
  hit(key: string): boolean {
    const t = this.now();
    const arr = (this.hits.get(key) ?? []).filter((x) => x > t - this.windowMs);
    if (arr.length >= this.limit) {
      this.hits.set(key, arr);
      return false;
    }
    arr.push(t);
    this.hits.set(key, arr);
    this.gc(t);
    return true;
  }

  /** True if the key is currently blocked (does not record a hit). */
  blocked(key: string): boolean {
    const t = this.now();
    const arr = (this.hits.get(key) ?? []).filter((x) => x > t - this.windowMs);
    return arr.length >= this.limit;
  }

  retryAfterSeconds(key: string): number {
    const arr = this.hits.get(key);
    if (!arr || arr.length === 0) return 0;
    const oldest = Math.min(...arr);
    return Math.max(1, Math.ceil((oldest + this.windowMs - this.now()) / 1000));
  }

  private gc(t: number): void {
    if (this.hits.size < 1000) return;
    for (const [k, v] of this.hits) if (v.every((x) => x <= t - this.windowMs)) this.hits.delete(k);
  }
}
