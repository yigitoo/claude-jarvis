import { IDEMPOTENCY_KEY_RE, IDEMPOTENCY_TTL_MS } from "../constants.js";
import { systemClock, type Clock } from "../util/clock.js";
import { sha256Hex } from "../util/crypto.js";
import { readJson, writeJson, quarantineFile } from "../util/fs.js";

interface Entry {
  taskId: string;
  bodyHash: string;
  at: number;
}

export type IdempotencyLookup = { kind: "miss" } | { kind: "hit"; taskId: string } | { kind: "conflict" };

export class InvalidIdempotencyKeyError extends Error {
  override name = "InvalidIdempotencyKeyError";
}

/**
 * Idempotency-Key handling for POST /v1/tasks: same key (per device) within 24h
 * returns the same task; same key with a different body is a conflict.
 */
export class IdempotencyStore {
  private entries: Record<string, Entry>;

  constructor(
    private readonly file: string,
    private readonly clock: Clock = systemClock,
  ) {
    try {
      this.entries = readJson<Record<string, Entry>>(file, {});
    } catch {
      // Only a replay cache: losing it is harmless, refusing to start is not.
      quarantineFile(file);
      this.entries = {};
    }
  }

  static validate(key: string): void {
    if (!IDEMPOTENCY_KEY_RE.test(key)) throw new InvalidIdempotencyKeyError("Idempotency-Key must be 1-128 chars of [A-Za-z0-9_.:-]");
  }

  private scoped(scope: string, key: string): string {
    return `${scope}:${key}`;
  }

  lookup(scope: string, key: string, body: unknown): IdempotencyLookup {
    this.prune();
    const e = this.entries[this.scoped(scope, key)];
    if (!e) return { kind: "miss" };
    return e.bodyHash === sha256Hex(JSON.stringify(body)) ? { kind: "hit", taskId: e.taskId } : { kind: "conflict" };
  }

  remember(scope: string, key: string, body: unknown, taskId: string): void {
    this.entries[this.scoped(scope, key)] = { taskId, bodyHash: sha256Hex(JSON.stringify(body)), at: this.clock.now() };
    writeJson(this.file, this.entries);
  }

  private prune(): void {
    const cutoff = this.clock.now() - IDEMPOTENCY_TTL_MS;
    for (const [k, e] of Object.entries(this.entries)) if (e.at < cutoff) delete this.entries[k];
  }
}
