import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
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

/**
 * Moves a file that no longer parses aside (`<path>.corrupt-<ms>`) so the next write starts
 * fresh without destroying what was there. Returns the backup path, or null if nothing moved.
 */
export function quarantineFile(path: string, now = Date.now()): string | null {
  if (!existsSync(path)) return null;
  const backup = `${path}.corrupt-${now}`;
  try {
    renameSync(path, backup);
    return backup;
  } catch {
    return null;
  }
}

/**
 * Reads a JSON file through a schema. A file that is missing gives `fallback`; one that is not
 * JSON or fails the schema is quarantined (kept beside it) and also gives `fallback`, so a later
 * save can't silently overwrite the user's data.
 */
export function readJsonChecked<T>(path: string, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { message: string } } }, fallback: T, log?: (msg: string) => void): T {
  let raw: unknown;
  try {
    raw = readJson<unknown>(path, undefined);
  } catch (err) {
    const backup = quarantineFile(path);
    log?.(`${(err as Error).message}; kept it as ${backup ?? "(could not move)"}`);
    return fallback;
  }
  if (raw === undefined) return fallback;
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const backup = quarantineFile(path);
  log?.(`${path} did not match its schema (${parsed.error.message.slice(0, 200)}); kept it as ${backup ?? "(could not move)"}`);
  return fallback;
}

const sleepBuf = new Int32Array(new SharedArrayBuffer(4));

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
};

const lockOwner = (lock: string): string | null => {
  try {
    return readFileSync(`${lock}/owner`, "utf8");
  } catch {
    return null;
  }
};

/** Creates `dir` already holding `owner`, in one step: a lock never exists without its owner. */
function createOwned(dir: string, owner: string): boolean {
  const tmp = `${dir}.new-${owner.replace(":", "-")}`;
  mkdirSync(tmp, { mode: PRIVATE_DIR_MODE });
  writeFileSync(`${tmp}/owner`, owner, { mode: PRIVATE_FILE_MODE });
  try {
    renameSync(tmp, dir); // fails (ENOTEMPTY/EEXIST) when the lock is held
    return true;
  } catch (err) {
    rmSync(tmp, { recursive: true, force: true });
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOTEMPTY" || code === "EEXIST" || code === "EISDIR" || code === "EPERM") return false;
    throw err;
  }
}

/**
 * Runs `fn` holding `<path>.lock`, a directory, so two processes (the daemon and the MCP server
 * it starts for an agent) don't interleave a read-modify-write of the same file. The lock names
 * its owner ("pid:nonce", new for every acquisition): one whose process is gone is taken over at
 * once, and so is one older than `staleMs` (a reused pid). Takeovers happen one at a time under
 * `<path>.lock.takeover` and re-check the owner there, so a fresh lock is never removed by mistake.
 * Past `waitMs` this throws.
 */
export function withFileLock<T>(path: string, fn: () => T, { waitMs = 2000, staleMs = 10_000 } = {}): T {
  const lock = `${path}.lock`;
  const me = `${process.pid}:${randomBytes(6).toString("hex")}`;
  ensureDir(dirname(lock));
  const deadline = Date.now() + waitMs;
  for (;;) {
    if (createOwned(lock, me)) break;
    let age = 0;
    try {
      age = Date.now() - statSync(lock).mtimeMs;
    } catch {
      continue; // released between the two calls
    }
    const owner = lockOwner(lock);
    const pid = owner ? Number(owner.split(":")[0]) : NaN;
    const dead = Number.isInteger(pid) && pid > 0 && !alive(pid);
    if (dead || age > staleMs) {
      takeOver(lock, owner);
      continue;
    }
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${lock}`);
    Atomics.wait(sleepBuf, 0, 0, 10);
  }
  try {
    return fn();
  } finally {
    // Only our own: a lock taken over from us (we ran past staleMs) belongs to someone else now.
    if (lockOwner(lock) === me) rmSync(lock, { recursive: true, force: true });
  }
}

/** Removes `lock` if it still belongs to `owner`, the one judged stale; one taker at a time. */
function takeOver(lock: string, owner: string | null): void {
  const gate = `${lock}.takeover`;
  try {
    mkdirSync(gate, { mode: PRIVATE_DIR_MODE });
  } catch {
    // Someone else is taking over; a gate left by a process that died there goes after 2s.
    try {
      if (Date.now() - statSync(gate).mtimeMs > 2000) rmSync(gate, { recursive: true, force: true });
    } catch {
      /* gone already */
    }
    return;
  }
  try {
    if (lockOwner(lock) === owner) rmSync(lock, { recursive: true, force: true });
  } finally {
    rmSync(gate, { recursive: true, force: true });
  }
}
