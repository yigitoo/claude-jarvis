import type { ConfigStore } from "../config/config.js";

/** CLI output sink (injected so commands are testable). */
export interface CliIO {
  out(line?: string): void;
  err(line: string): void;
  /** Reads all of stdin (for `jarvis brain add` without --file). */
  stdin(): Promise<string>;
}

export const processIO: CliIO = {
  out: (l = "") => process.stdout.write(l + "\n"),
  err: (l) => process.stderr.write(l + "\n"),
  stdin: async () => {
    const chunks: Buffer[] = [];
    for await (const c of process.stdin) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString("utf8");
  },
};

export class UsageError extends Error {
  override name = "UsageError";
}

export type CommandHandler = (args: string[], ctx: CommandContext) => Promise<number>;

export interface CommandContext {
  io: CliIO;
  config: ConfigStore;
}

/** First positional + rest; throws UsageError with the given usage when missing. */
export function requireArg(args: string[], index: number, usage: string): string {
  const v = args[index];
  if (v === undefined || v.startsWith("--")) throw new UsageError(usage);
  return v;
}

export function table(rows: string[][]): string[] {
  const widths = rows.reduce<number[]>((w, r) => r.map((cell, i) => Math.max(w[i] ?? 0, cell.length)), []);
  return rows.map((r) => r.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  ").trimEnd());
}
