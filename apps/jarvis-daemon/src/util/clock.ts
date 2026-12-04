/** Injectable time source so TTLs, expiries and rate limits are testable. */
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export const isoAt = (ms: number): string => new Date(ms).toISOString();
export const nowIso = (clock: Clock = systemClock): string => isoAt(clock.now());
