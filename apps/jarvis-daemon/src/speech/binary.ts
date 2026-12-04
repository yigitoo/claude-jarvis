import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import { findOnPath } from "../util/which.js";

/** Names whisper.cpp's HTTP server ships under (Homebrew uses `whisper-server`; some builds the older name). */
export const WHISPER_SERVER_NAMES = ["whisper-server", "whisper.cpp-server"] as const;

/** Homebrew prefixes (Apple Silicon, Intel, Linuxbrew); PATH may not include them under launchd. */
export const HOMEBREW_BIN_DIRS = ["/opt/homebrew/bin", "/usr/local/bin", "/home/linuxbrew/.linuxbrew/bin"] as const;

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export interface BinaryLookup {
  /** speech.binaryPath from config; when set it is the only candidate. */
  configured: string | null;
  env?: NodeJS.ProcessEnv;
  extraDirs?: readonly string[];
}

/** Resolves the whisper-server executable: config, then PATH, then the Homebrew prefixes. */
export function findWhisperServer({ configured, env = process.env, extraDirs = HOMEBREW_BIN_DIRS }: BinaryLookup): string | null {
  if (configured) return executable(configured) ? configured : null;
  for (const name of WHISPER_SERVER_NAMES) {
    const onPath = findOnPath(name, env);
    if (onPath) return onPath;
  }
  for (const dir of extraDirs) {
    for (const name of WHISPER_SERVER_NAMES) {
      const p = join(dir, name);
      if (executable(p)) return p;
    }
  }
  return null;
}
