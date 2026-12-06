import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { launchAgentLog, SYSTEMD_UNIT } from "../../setup/service.js";
import { UsageError, type CommandHandler } from "../io.js";

export const LOGS_USAGE = "usage: jarvis logs [-n <lines>] [-f]";

export interface LogsOptions {
  lines: number;
  follow: boolean;
}

export function parseLogsArgs(args: readonly string[]): LogsOptions {
  const o: LogsOptions = { lines: 50, follow: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "-f" || a === "--follow") o.follow = true;
    else if (a === "-n" || a === "--lines") {
      const n = Number(args[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 10_000) throw new UsageError("-n is a number from 1 to 10000");
      o.lines = n;
    } else throw new UsageError(LOGS_USAGE);
  }
  return o;
}

/**
 * Where the service writes: the launchd log on macOS, the user journal on Linux, or the file
 * `jarvis setup` uses when it starts Jarvis in the background. The newest existing file wins.
 */
export function logSource(platform: NodeJS.Platform, home: string, jarvisHome: string, exists: (p: string) => number | null): { cmd: string; args: (o: LogsOptions) => string[]; where: string } | null {
  const files = [platform === "darwin" ? launchAgentLog(home) : null, join(jarvisHome, "daemon.log")]
    .filter((p): p is string => p !== null)
    .map((p) => ({ p, at: exists(p) }))
    .filter((f): f is { p: string; at: number } => f.at !== null)
    .sort((a, b) => b.at - a.at);
  const file = files[0];
  if (file) return { cmd: "tail", args: (o) => ["-n", String(o.lines), ...(o.follow ? ["-F"] : []), file.p], where: file.p };
  if (platform === "linux") return { cmd: "journalctl", args: (o) => ["--user", "-u", SYSTEMD_UNIT, "-n", String(o.lines), "--no-pager", ...(o.follow ? ["-f"] : [])], where: `journalctl --user -u ${SYSTEMD_UNIT}` };
  return null;
}

const mtime = (p: string): number | null => (existsSync(p) ? statSync(p).mtimeMs : null);

/** `jarvis logs`: the service's recent output, or follow it with -f. */
export const logsCommand: CommandHandler = async (args, { io, config }) => {
  const o = parseLogsArgs(args);
  const src = logSource(process.platform, homedir(), config.paths.home, mtime);
  if (!src) {
    io.out("No service log yet. Jarvis started with `jarvis start` writes to that terminal; `jarvis setup` installs the background service.");
    return 0;
  }
  if (src.cmd === "tail") io.err(`${src.where}${o.follow ? " (Ctrl-C to stop)" : ""}`);
  return await new Promise<number>((resolve) => {
    const child = spawn(src.cmd, src.args(o), { stdio: "inherit" });
    child.on("error", (e) => {
      io.err(`Couldn't run ${src.cmd}: ${e.message}`);
      resolve(1);
    });
    child.on("exit", (code, signal) => resolve(signal === "SIGINT" ? 0 : (code ?? 0)));
  });
};
