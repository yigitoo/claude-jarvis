import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync, type Stats } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { EDITOR_FILE_MAX_BYTES, EDITOR_PATHS_MAX, VIEWER_FILE_MAX_BYTES, type WorkspaceDir, type WorkspaceEntry, type WorkspaceFileContent, type WorkspacePaths } from "@superskill/protocol";
import { ProblemCode, ServiceError } from "../errors.js";
import { isControlPath, isSecretPath } from "../security/risk/paths.js";

/** Never listed, read or written: the repository's own database. */
const HIDDEN = new Set([".git", ".ds_store"]);
/** Case-insensitive: macOS and Windows file systems treat ".GIT" as ".git". */
export const isHidden = (name: string) => HIDDEN.has(name.toLowerCase());
/** Listed in the tree, but quick open does not walk into them. */
export const HEAVY_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".turbo", ".cache", "coverage", "target", ".venv", "venv", "__pycache__", ".gradle", "Pods", "DerivedData", ".svelte-kit", ".parcel-cache"]);
const BINARY_SNIFF_BYTES = 8000;
const utf8 = new TextDecoder("utf-8", { fatal: true });

export const forbidden = (detail: string) => new ServiceError(403, ProblemCode.forbidden, "Not allowed", detail);
export const notFound = () => new ServiceError(404, ProblemCode.notFound, "File not found");

export const hashOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const toPosix = (p: string) => p.split(sep).join("/");

/** True when `p` is `root` itself or below it (both already real, absolute paths). */
function within(root: string, p: string): boolean {
  const rel = relative(root, p);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/** Why a file can be read but not saved from the app, or undefined when it can be saved. */
export function readOnlyReason(rel: string): string | undefined {
  if (isControlPath(rel)) return "This file controls what may run on the computer (hooks, CI, agent settings). Edit it on the computer.";
  return undefined;
}

/** Text or not: no NUL byte near the start and valid UTF-8 throughout. */
export function decodeText(bytes: Buffer): string | null {
  if (bytes.subarray(0, BINARY_SNIFF_BYTES).includes(0)) return null;
  try {
    return utf8.decode(bytes);
  } catch {
    return null;
  }
}

/**
 * The lexical half of every path check, shared with the server projects: relative, no "..", no
 * .git, no secret files. Returns the normalised "/"-separated form ("" = the root).
 */
export function checkRel(input: string): string {
  const raw = input.replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) throw forbidden("Paths are relative to the project.");
  const parts = raw.split("/").filter((s) => s !== "" && s !== ".");
  if (parts.some((s) => s === "..")) throw forbidden("Paths may not leave the project.");
  if (parts.some(isHidden)) throw forbidden("The .git folder is not available here.");
  const rel = parts.join("/");
  if (rel && isSecretPath(rel)) throw forbidden("Secret files (.env, keys, credentials) are not opened from the app.");
  return rel;
}

/** A real path (relative to the root) the app may not reach through a link. */
export function refuseRealRel(relReal: string): void {
  if (relReal && (relReal.split("/").some(isHidden) || isSecretPath(relReal))) throw forbidden("This path points to a file the app may not open.");
}

/**
 * A workspace's files for the code screen. Every path is relative to the workspace root; it is
 * checked lexically (no "..", no absolute paths, no .git) and then by its real path, so a symlink
 * that points out of the workspace is refused. Secret files are never served.
 */
export class WorkspaceFs {
  private readonly root: string;

  constructor(root: string) {
    try {
      this.root = realpathSync(root);
    } catch {
      throw new ServiceError(404, ProblemCode.notFound, "Project folder not found", "The project's folder is missing on the computer.");
    }
  }

  /** Lexical checks, then the absolute (not yet real) path and its normalised relative form. */
  private lexical(input: string): { abs: string; rel: string } {
    const rel = checkRel(input);
    return { abs: rel ? join(this.root, ...rel.split("/")) : this.root, rel };
  }

  /** The real path of an existing entry, refused when it resolves outside the workspace. */
  private real(abs: string): string {
    let real: string;
    try {
      real = realpathSync(abs);
    } catch {
      throw notFound();
    }
    if (!within(this.root, real)) throw forbidden("This path points outside the project.");
    refuseRealRel(toPosix(relative(this.root, real)));
    return real;
  }

  list(path: string): WorkspaceDir {
    const { abs, rel } = this.lexical(path);
    const dir = this.real(abs);
    if (!statSync(dir).isDirectory()) throw new ServiceError(400, ProblemCode.badRequest, "Not a folder");
    const entries: WorkspaceEntry[] = [];
    for (const name of readdirSync(dir)) {
      if (isHidden(name)) continue;
      const childRel = rel ? `${rel}/${name}` : name;
      if (isSecretPath(childRel)) continue;
      const child = join(dir, name);
      let st: Stats;
      let link = false;
      try {
        const l = lstatSync(child);
        link = l.isSymbolicLink();
        if (link && !within(this.root, realpathSync(child))) continue;
        st = statSync(child);
      } catch {
        continue; // dangling link or vanished entry
      }
      if (st.isDirectory()) entries.push({ name, path: childRel, type: "dir", ...(link ? { link } : {}) });
      else if (st.isFile()) entries.push({ name, path: childRel, type: "file", size: st.size, ...(link ? { link } : {}) });
    }
    entries.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
    return { path: rel, entries };
  }

  /** Every file under the root (skipping heavy folders and links), for quick open. */
  paths(max = EDITOR_PATHS_MAX): WorkspacePaths {
    const out: string[] = [];
    const queue: string[] = [""];
    let truncated = false;
    while (queue.length > 0 && !truncated) {
      const rel = queue.shift()!;
      let names: string[];
      try {
        names = readdirSync(rel ? join(this.root, rel) : this.root);
      } catch {
        continue;
      }
      names.sort();
      for (const name of names) {
        if (isHidden(name)) continue;
        const childRel = rel ? `${rel}/${name}` : name;
        let st: Stats;
        try {
          st = lstatSync(join(this.root, childRel));
        } catch {
          continue;
        }
        if (st.isSymbolicLink()) continue;
        if (st.isDirectory()) {
          if (!HEAVY_DIRS.has(name)) queue.push(childRel);
        } else if (st.isFile() && !isSecretPath(childRel)) {
          if (out.length >= max) {
            truncated = true;
            break;
          }
          out.push(childRel);
        }
      }
    }
    return { paths: out, truncated };
  }

  read(path: string): WorkspaceFileContent {
    const { abs, rel } = this.lexical(path);
    if (!rel) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    const real = this.real(abs);
    const st = statSync(real);
    if (!st.isFile()) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    if (st.size > EDITOR_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files up to 1 MB open in the editor.");
    const bytes = readFileSync(real);
    const content = decodeText(bytes);
    if (content === null) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary file", "Only text files open in the editor.");
    const readOnly = readOnlyReason(rel) ?? readOnlyReason(toPosix(relative(this.root, real)));
    return { path: rel, content, size: st.size, modifiedAt: st.mtime.toISOString(), hash: hashOf(bytes), ...(readOnly ? { readOnly } : {}) };
  }

  /** Any file's bytes, for the viewers. */
  raw(path: string): { path: string; bytes: Buffer } {
    const { abs, rel } = this.lexical(path);
    if (!rel) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    const real = this.real(abs);
    const st = statSync(real);
    if (!st.isFile()) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    if (st.size > VIEWER_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files up to 25 MB open in the viewer.");
    return { path: rel, bytes: readFileSync(real) };
  }

  /**
   * Saves a text file. baseHash must match what is on disk (someone else may have changed it:
   * an agent, the computer's own editor), or null for a new file. Written to a temporary file next
   * to the real target and renamed over it, so a crash never leaves half a file.
   */
  write(path: string, content: string, baseHash: string | null): WorkspaceFileContent {
    const { abs, rel } = this.lexical(path);
    if (!rel) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    const bytes = Buffer.from(content, "utf8");
    if (bytes.length > EDITOR_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files up to 1 MB can be saved from the editor.");
    if (content.includes("\0")) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary content", "Only text can be saved from the editor.");
    const reason = readOnlyReason(rel);
    if (reason) throw forbidden(reason);

    let target: string;
    let mode: number | null = null;
    if (existsSync(abs) || isDanglingLink(abs)) {
      target = this.real(abs);
      const relReal = toPosix(relative(this.root, target));
      const realReason = readOnlyReason(relReal);
      if (realReason) throw forbidden(realReason);
      const st = statSync(target);
      if (!st.isFile()) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
      if (st.size > EDITOR_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large");
      const current = readFileSync(target);
      if (decodeText(current) === null) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary file", "Only text files can be saved from the editor.");
      if (baseHash === null) throw new ServiceError(409, ProblemCode.conflict, "File exists", "A file with this name already exists.");
      if (hashOf(current) !== baseHash) throw new ServiceError(409, ProblemCode.conflict, "Changed on the computer", "The file changed since you opened it. Reload it, or save a copy.");
      mode = st.mode & 0o7777;
    } else {
      if (baseHash !== null) throw new ServiceError(409, ProblemCode.conflict, "File is gone", "The file was deleted or moved since you opened it.");
      const parent = this.real(dirname(abs));
      if (!statSync(parent).isDirectory()) throw new ServiceError(400, ProblemCode.badRequest, "Not a folder");
      target = join(parent, basename(abs));
      // Through a symlinked folder ("docs/wf" -> ".github/workflows") the new file may land in a
      // control path the lexical check never saw.
      const realReason = readOnlyReason(toPosix(relative(this.root, target)));
      if (realReason) throw forbidden(realReason);
    }

    const tmp = join(dirname(target), `.${basename(target)}.jarvis-${process.pid}-${Date.now()}.tmp`);
    try {
      writeFileSync(tmp, bytes, { flag: "wx" });
      if (mode !== null) chmodSync(tmp, mode);
      renameSync(tmp, target);
    } catch (err) {
      rmSync(tmp, { force: true });
      throw err;
    }
    return this.read(rel);
  }
}

function isDanglingLink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
