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

/** mlx-audio's server entry point (`pip install "mlx-audio[server]"` or `uv tool install mlx-audio`). */
export const MLX_AUDIO_SERVER_NAMES = ["mlx_audio.server"] as const;

/** Environment override for the mlx_audio.server path (wins over PATH, loses to config). */
export const MLX_AUDIO_SERVER_ENV = "JARVIS_MLX_AUDIO_SERVER";

/** Where `uv tool install` and `pip install --user` put entry points. */
export const userBinDirs = (home: string): string[] => [join(home, ".local", "bin")];

/** How to start mlx-audio's server: an entry-point executable, or a Python with `-m mlx_audio.server`. */
export interface MlxAudioLauncher {
  bin: string;
  /** Arguments before the server's own flags ([] or ["-m", "mlx_audio.server"]). */
  prefix: string[];
}

export interface MlxAudioLookup {
  /** speech.tts.binaryPath: the mlx_audio.server executable; when set it is the only candidate. */
  binaryPath: string | null;
  /** speech.tts.python: a Python that has mlx-audio installed (used when binaryPath is unset). */
  python: string | null;
  env?: NodeJS.ProcessEnv;
  extraDirs?: readonly string[];
}

/** Resolves mlx-audio's server: config binaryPath, config python, $JARVIS_MLX_AUDIO_SERVER, PATH, then user and Homebrew bins. */
export function findMlxAudioServer({ binaryPath, python, env = process.env, extraDirs = HOMEBREW_BIN_DIRS }: MlxAudioLookup): MlxAudioLauncher | null {
  if (binaryPath) return executable(binaryPath) ? { bin: binaryPath, prefix: [] } : null;
  if (python) return executable(python) ? { bin: python, prefix: ["-m", "mlx_audio.server"] } : null;
  const fromEnv = env[MLX_AUDIO_SERVER_ENV];
  if (fromEnv) return executable(fromEnv) ? { bin: fromEnv, prefix: [] } : null;
  const found = findExecutable(MLX_AUDIO_SERVER_NAMES, env, extraDirs);
  return found ? { bin: found, prefix: [] } : null;
}
