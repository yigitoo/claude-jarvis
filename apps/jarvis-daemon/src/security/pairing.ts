import { randomInt } from "node:crypto";
import { safeEqual } from "./util.js";

/** No 0/O/1/I/L to keep codes readable if typed by hand. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PAIR_CODE_LENGTH = 8;
export const PAIR_CODE_TTL_MS = 5 * 60 * 1000;

export function generatePairCode(): string {
  let s = "";
  for (let i = 0; i < PAIR_CODE_LENGTH; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

interface PendingCode {
  code: string;
  expiresAt: number;
}

/**
 * In-memory pairing codes, owned by the running daemon. Codes are single use,
 * expire after 5 minutes and never touch disk. At most a handful are live at once.
 */
export class PairingManager {
  private codes: PendingCode[] = [];

  constructor(
    private readonly ttlMs = PAIR_CODE_TTL_MS,
    private readonly now: () => number = Date.now,
  ) {}

  create(): { code: string; expiresAt: Date } {
    this.prune();
    // Cap outstanding codes so a misbehaving local script can't grow memory or widen the guess space.
    while (this.codes.length >= 5) this.codes.shift();
    const code = generatePairCode();
    const expiresAt = this.now() + this.ttlMs;
    this.codes.push({ code, expiresAt });
    return { code, expiresAt: new Date(expiresAt) };
  }

  /** Returns true exactly once for a valid, unexpired code. */
  consume(input: string): boolean {
    this.prune();
    const normalized = input.trim().toUpperCase().replace(/[\s-]/g, "");
    let hit = -1;
    this.codes.forEach((c, i) => {
      if (safeEqual(c.code, normalized)) hit = i;
    });
    if (hit < 0) return false;
    this.codes.splice(hit, 1);
    return true;
  }

  outstanding(): number {
    this.prune();
    return this.codes.length;
  }

  private prune(): void {
    const t = this.now();
    this.codes = this.codes.filter((c) => c.expiresAt > t);
  }
}
