import type { DaemonLogLine } from "@superskill/protocol";
import { isoAt, systemClock, type Clock } from "../util/clock.js";

const KEEP = 1000;
/** A line is a problem only if it says so ("jarvis: ..." notes go to stderr by habit). */
const levelOf = (text: string): DaemonLogLine["level"] => (/\b(error|failed|fatal|exception)\b/i.test(text) ? "error" : /\bwarn(ing)?\b/i.test(text) ? "warn" : "info");
const LINE_MAX = 4000;
/** Bearer tokens and long hex/base64 secrets never reach the viewer, even if something logs one. */
const SECRET = /(Bearer\s+)[\w.~+/-]{12,}|\b(token|secret|password|key)(["'=:\s]+)[^\s"',]{8,}/gi;

export const redact = (s: string): string => s.replace(SECRET, (_m, bearer: string | undefined, name: string | undefined, sep: string | undefined) => (bearer ? `${bearer}[redacted]` : `${name}${sep}[redacted]`));

/**
 * The daemon's own recent output, for Settings > Logs. console.log/warn/error still write where
 * they always did (launchd's log file, journald); a copy of each line is kept here, newest 1000.
 */
export class LogBuffer {
  private readonly lines: DaemonLogLine[] = [];

  constructor(private readonly clock: Clock = systemClock) {}

  push(level: DaemonLogLine["level"], text: string): void {
    for (const part of redact(text).split("\n")) {
      if (!part.trim()) continue;
      this.lines.push({ at: isoAt(this.clock.now()), level, text: part.length > LINE_MAX ? `${part.slice(0, LINE_MAX)}…` : part });
    }
    if (this.lines.length > KEEP) this.lines.splice(0, this.lines.length - KEEP);
  }

  recent(limit = 300): DaemonLogLine[] {
    return this.lines.slice(-limit);
  }

  /**
   * Copies what the daemon writes to stdout and stderr (console.*, the CLI's own lines) into the
   * buffer; the streams still get every byte. Returns the undo (shutdown, tests).
   */
  captureConsole(): () => void {
    const streams = [process.stdout, process.stderr] as const;
    const orig = streams.map((s) => s.write);
    streams.forEach((stream, i) => {
      const write = orig[i]!;
      stream.write = ((chunk: unknown, ...rest: unknown[]) => {
        try {
          const text = typeof chunk === "string" ? chunk : Buffer.isBuffer(chunk) || chunk instanceof Uint8Array ? Buffer.from(chunk).toString("utf8") : "";
          // ANSI colours (the CLI's) are noise in the viewer.
          for (const line of text.replace(/\u001b\[[0-9;]*m/g, "").split("\n")) if (line.trim()) this.push(levelOf(line), line);
        } catch {
          // Never let logging break the daemon.
        }
        return (write as (...a: unknown[]) => boolean).call(stream, chunk, ...rest);
      }) as typeof stream.write;
    });
    return () => streams.forEach((stream, i) => (stream.write = orig[i]!));
  }
}
