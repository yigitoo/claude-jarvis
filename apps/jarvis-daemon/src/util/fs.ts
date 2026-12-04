import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PRIVATE_DIR_MODE, PRIVATE_FILE_MODE } from "../constants.js";

export function ensureDir(dir: string, mode = PRIVATE_DIR_MODE): void {
  mkdirSync(dir, { recursive: true, mode });
}

/** Atomic write (tmp + rename), owner-only permissions by default. */
export function writeFileAtomic(path: string, data: string | Buffer, mode = PRIVATE_FILE_MODE): void {
  ensureDir(dirname(path));
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, data, { mode });
  renameSync(tmp, path);
  try {
    chmodSync(path, mode);
  } catch {
    // Best effort: some filesystems (e.g. Windows) have no POSIX modes.
  }
}

export function writeJson(path: string, value: unknown, mode = PRIVATE_FILE_MODE): void {
  writeFileAtomic(path, JSON.stringify(value, null, 2) + "\n", mode);
}

export class CorruptFileError extends Error {
  constructor(readonly path: string, cause: Error) {
    super(`Could not parse ${path}: ${cause.message}`);
    this.name = "CorruptFileError";
  }
}

export function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (err) {
    throw new CorruptFileError(path, err as Error);
  }
}

export function fileMode(path: string): number | null {
  try {
    return statSync(path).mode & 0o777;
  } catch {
    return null;
  }
}
