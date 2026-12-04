import { appendFileSync, chmodSync, existsSync } from "node:fs";
import { AUDIT_FILE_MODE } from "./constants.js";
import { errorMessage } from "./errors.js";
import { nowIso, systemClock, type Clock } from "./util/clock.js";

export interface AuditEntry {
  deviceId: string | null;
  ip: string | null;
  method: string;
  route: string;
  path: string;
  status: number;
  taskId: string | null;
  resourceId?: string | null;
}

/** Append-only JSONL audit log (owner-only permissions). */
export class AuditLog {
  constructor(
    private readonly file: string,
    private readonly clock: Clock = systemClock,
  ) {}

  write(entry: AuditEntry | (Omit<AuditEntry, "method" | "route" | "path" | "status"> & { event: string })): void {
    const fresh = !existsSync(this.file);
    try {
      appendFileSync(this.file, JSON.stringify({ at: nowIso(this.clock), ...entry }) + "\n", { mode: AUDIT_FILE_MODE });
      if (fresh) chmodSync(this.file, AUDIT_FILE_MODE);
    } catch (err) {
      console.error("[jarvis] audit log write failed:", errorMessage(err));
    }
  }
}
