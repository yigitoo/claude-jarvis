import { format } from "node:util";

/** Prefix each non-empty line with the ISO time, so the daemon log says when things happened. */
export function stampLines(text: string, now: Date): string {
  const at = now.toISOString();
  return text
    .split("\n")
    .map((line) => (line ? `${at} ${line}` : line))
    .join("\n");
}

/**
 * Timestamp everything the daemon prints (console.* and the CLI's own lines) when it runs under
 * launchd or systemd, where stdout is the log file. Interactive runs stay unstamped.
 */
export function stampConsole(write: { out: (s: string) => void; err: (s: string) => void }): { out: (l?: string) => void; err: (l: string) => void } {
  // util.format is what console itself uses: %s placeholders, circular objects, Error causes.
  const fmt = (args: unknown[]): string => format(...args);
  const out = (l = ""): void => write.out(stampLines(l, new Date()) + "\n");
  const err = (l: string): void => write.err(stampLines(l, new Date()) + "\n");
  console.log = (...a: unknown[]) => out(fmt(a));
  console.info = console.log;
  console.warn = (...a: unknown[]) => err(fmt(a));
  console.error = console.warn;
  return { out, err };
}

/** Stamp only a plain log file: a terminal needs no time, and journald (JOURNAL_STREAM set) adds its own. */
export function shouldStamp(o: { isTTY: boolean | undefined; env: NodeJS.ProcessEnv }): boolean {
  return !o.isTTY && !o.env.JOURNAL_STREAM;
}
