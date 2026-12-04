import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import { findOnPath } from "../util/which.js";

/** Names whisper.cpp's HTTP server ships under (Homebrew uses `whisper-server`; some builds the older name). */
export const WHISPER_SERVER_NAMES = ["whisper-server", "whisper.cpp-server"] as const;

/** transcribe.cpp's example CLI (`build/bin/transcribe-cli` after a CMake build; no install target). */
export const TRANSCRIBE_CLI_NAMES = ["transcribe-cli"] as const;

/** Environment override for the transcribe-cli path (wins over PATH, loses to speech.parakeet.binaryPath). */
export const TRANSCRIBE_CLI_ENV = "JARVIS_TRANSCRIBE_CLI";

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

/** First executable among `names`: PATH, then `extraDirs`. */
function findExecutable(names: readonly string[], env: NodeJS.ProcessEnv, extraDirs: readonly string[]): string | null {
  for (const name of names) {
    const onPath = findOnPath(name, env);
    if (onPath) return onPath;
  }
  for (const dir of extraDirs) {
    for (const name of names) {
      const p = join(dir, name);
      if (executable(p)) return p;
    }
  }
  return null;
}

/** Resolves the whisper-server executable: config, then PATH, then the Homebrew prefixes. */
export function findWhisperServer({ configured, env = process.env, extraDirs = HOMEBREW_BIN_DIRS }: BinaryLookup): string | null {
  if (configured) return executable(configured) ? configured : null;
  return findExecutable(WHISPER_SERVER_NAMES, env, extraDirs);
}

/** Resolves transcribe.cpp's transcribe-cli: config, then $JARVIS_TRANSCRIBE_CLI, then PATH, then the Homebrew prefixes. */
export function findTranscribeCli({ configured, env = process.env, extraDirs = HOMEBREW_BIN_DIRS }: BinaryLookup): string | null {
  if (configured) return executable(configured) ? configured : null;
  const fromEnv = env[TRANSCRIBE_CLI_ENV];
  if (fromEnv) return executable(fromEnv) ? fromEnv : null;
  return findExecutable(TRANSCRIBE_CLI_NAMES, env, extraDirs);
}
