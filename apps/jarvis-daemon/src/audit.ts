import { appendFileSync, chmodSync, existsSync, renameSync, statSync } from "node:fs";
import { AUDIT_FILE_MODE } from "./constants.js";
import { errorMessage } from "./errors.js";
import { nowIso, systemClock, type Clock } from "./util/clock.js";

export interface AuditEntry {
  deviceId: string | null;
  /** The user the device belongs to. */
  userId?: string | null;
  ip: string | null;
  method: string;
  route: string;
  path: string;
  status: number;
  taskId: string | null;
  resourceId?: string | null;
}

/** Past this the log moves to `<file>.1` (one generation kept) and a new one starts. */
const AUDIT_MAX_BYTES = 10 * 1024 * 1024;
const CHECK_EVERY = 200;

/** Append-only JSONL audit log (owner-only permissions), rotated at 10 MB. */
export class AuditLog {
  private writes = 0;
  constructor(
    private readonly file: string,
    private readonly clock: Clock = systemClock,
  ) {}

  write(entry: AuditEntry | (Omit<AuditEntry, "method" | "route" | "path" | "status"> & { event: string })): void {
    if (++this.writes % CHECK_EVERY === 0) this.rotate();
    const fresh = !existsSync(this.file);
    try {
      appendFileSync(this.file, JSON.stringify({ at: nowIso(this.clock), ...entry }) + "\n", { mode: AUDIT_FILE_MODE });
      if (fresh) chmodSync(this.file, AUDIT_FILE_MODE);
    } catch (err) {
      console.error("[jarvis] audit log write failed:", errorMessage(err));
    }
  }

  private rotate(): void {
    try {
      if (statSync(this.file).size > AUDIT_MAX_BYTES) renameSync(this.file, `${this.file}.1`);
    } catch {
      // Missing or unreadable: the next write starts a new file.
    }
  }
}
