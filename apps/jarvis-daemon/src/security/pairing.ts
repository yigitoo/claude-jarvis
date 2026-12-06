import { randomInt } from "node:crypto";
import { PAIR_CODE_ALPHABET, PAIR_CODE_LENGTH, PAIR_CODE_TTL_MS, PAIR_CODES_MAX_OUTSTANDING } from "../constants.js";
import { systemClock, type Clock } from "../util/clock.js";
import { safeEqual } from "../util/crypto.js";
import { LEGACY_OWNER } from "../db/database.js";

export function generatePairCode(): string {
  let s = "";
  for (let i = 0; i < PAIR_CODE_LENGTH; i++) s += PAIR_CODE_ALPHABET[randomInt(PAIR_CODE_ALPHABET.length)];
  return s;
}

export function normalizePairCode(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]/g, "");
}

interface PendingCode {
  code: string;
  expiresAt: number;
  /** The user a device paired with this code belongs to. */
  userId: string;
}

/**
 * Pairing codes owned by the running daemon: in memory only, single use,
 * short TTL, and only a few outstanding at once.
 */
export class PairingManager {
  private codes: PendingCode[] = [];

  constructor(
    private readonly clock: Clock = systemClock,
    private readonly ttlMs = PAIR_CODE_TTL_MS,
  ) {}

  create(userId: string = LEGACY_OWNER): { code: string; expiresAt: Date } {
    this.prune();
    while (this.codes.length >= PAIR_CODES_MAX_OUTSTANDING) this.codes.shift();
    const code = generatePairCode();
    const expiresAt = this.clock.now() + this.ttlMs;
    this.codes.push({ code, expiresAt, userId });
    return { code, expiresAt: new Date(expiresAt) };
  }

  /** The code's user, exactly once for a valid, unexpired code; null otherwise. */
  consume(input: string): string | null {
    this.prune();
    const normalized = normalizePairCode(input);
    let hit = -1;
    this.codes.forEach((c, i) => {
      if (safeEqual(c.code, normalized)) hit = i;
    });
    if (hit < 0) return null;
    return this.codes.splice(hit, 1)[0]!.userId;
  }

  outstanding(): number {
    this.prune();
    return this.codes.length;
  }

  private prune(): void {
    const t = this.clock.now();
    this.codes = this.codes.filter((c) => c.expiresAt > t);
  }
}
