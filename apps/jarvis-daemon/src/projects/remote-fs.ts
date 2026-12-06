import { EDITOR_FILE_MAX_BYTES, EDITOR_PATHS_MAX, VIEWER_FILE_MAX_BYTES, type WorkspaceDir, type WorkspaceEntry, type WorkspaceFileContent, type WorkspacePaths } from "@superskill/protocol";
import { ProblemCode, ServiceError } from "../errors.js";
import { shQuote, sshArgs } from "../remote/ssh.js";
import { isSecretPath } from "../security/risk/paths.js";
import { runProcess, type RunResult } from "../speech/process.js";
import { HEAVY_DIRS, checkRel, decodeText, forbidden, hashOf, notFound, readOnlyReason, refuseRealRel } from "./workspace-fs.js";

type Run = (cmd: string, args: readonly string[], o: { timeoutMs: number; input?: string }) => Promise<RunResult>;

const TIMEOUT_MS = 30_000;

/**
 * Runs on the server with python3 (Ubuntu and macOS have it): one operation per call, its request
 * as JSON on stdin, its answer as one JSON line. The containment check (the real path stays inside
 * the project) happens here, on the machine that has the files; the secret and control-file rules
 * stay in the daemon, which checks the real relative path python reports back.
 */
const SCRIPT = String.raw`
import base64, hashlib, json, os, stat, sys
req = json.loads(sys.stdin.read())
root = os.path.realpath(os.path.expanduser(req["root"]))
def out(o): sys.stdout.write(json.dumps(o)); sys.exit(0)
def err(code, msg): out({"error": code, "message": msg})
if not os.path.isdir(root): err("noproject", "The project's folder is missing on the server.")
def inside(p):
    r = os.path.relpath(p, root)
    return r == "." or not (r == ".." or r.startswith("../") or os.path.isabs(r))
def rel_of(p):
    r = os.path.relpath(p, root)
    return "" if r == "." else r.replace(os.sep, "/")
def real(rel):
    p = os.path.join(root, rel) if rel else root
    if not os.path.lexists(p): err("notfound", "File not found")
    rp = os.path.realpath(p)
    if not os.path.exists(rp): err("notfound", "File not found")
    if not inside(rp): err("outside", "This path points outside the project.")
    return rp
op = req["op"]
hidden = set(req["hidden"])
if op == "list":
    d = real(req["rel"])
    if not os.path.isdir(d): err("notdir", "Not a folder")
    entries = []
    for name in os.listdir(d):
        if name.lower() in hidden: continue
        child = os.path.join(d, name)
        try:
            link = os.path.islink(child)
            if link and not inside(os.path.realpath(child)): continue
            st = os.stat(child)
        except OSError:
            continue
        crel = (req["rel"] + "/" + name) if req["rel"] else name
        if stat.S_ISDIR(st.st_mode): entries.append({"name": name, "path": crel, "type": "dir", "link": link})
        elif stat.S_ISREG(st.st_mode): entries.append({"name": name, "path": crel, "type": "file", "size": st.st_size, "link": link})
    out({"entries": entries})
if op == "paths":
    heavy = set(req["heavy"]); limit = req["max"]; found = []; truncated = False; queue = [""]
    while queue and not truncated:
        rel = queue.pop(0)
        try: names = sorted(os.listdir(os.path.join(root, rel) if rel else root))
        except OSError: continue
        for name in names:
            if name.lower() in hidden: continue
            crel = (rel + "/" + name) if rel else name
            try: st = os.lstat(os.path.join(root, crel))
            except OSError: continue
            if stat.S_ISLNK(st.st_mode): continue
            if stat.S_ISDIR(st.st_mode):
                if name not in heavy: queue.append(crel)
            elif stat.S_ISREG(st.st_mode):
                if len(found) >= limit: truncated = True; break
                found.append(crel)
    out({"paths": found, "truncated": truncated})
if op == "read":
    rp = real(req["rel"])
    if not os.path.isfile(rp): err("notfile", "Not a file")
    st = os.stat(rp)
    if st.st_size > req["max"]: err("toolarge", "File too large")
    with open(rp, "rb") as f: data = f.read()
    out({"realRel": rel_of(rp), "size": st.st_size, "mtime": st.st_mtime, "b64": base64.b64encode(data).decode()})
if op == "resolve":
    p = os.path.join(root, req["rel"])
    if os.path.lexists(p):
        rp = real(req["rel"])
        if not os.path.isfile(rp): err("notfile", "Not a file")
        out({"exists": True, "realRel": rel_of(rp)})
    parent = real(os.path.dirname(req["rel"]))
    if not os.path.isdir(parent): err("notdir", "Not a folder")
    out({"exists": False, "realRel": rel_of(os.path.join(parent, os.path.basename(req["rel"])))})
if op == "write":
    target = os.path.join(root, req["realRel"])
    if not inside(os.path.realpath(os.path.dirname(target))): err("outside", "This path points outside the project.")
    data = base64.b64decode(req["b64"])
    mode = None
    if os.path.lexists(target):
        if os.path.realpath(target) != target: err("conflict", "The file moved since you opened it.")
        with open(target, "rb") as f: cur = f.read()
        if req["baseHash"] is None: err("exists", "A file with this name already exists.")
        if hashlib.sha256(cur).hexdigest() != req["baseHash"]: err("changed", "The file changed since you opened it. Reload it, or save a copy.")
        mode = stat.S_IMODE(os.stat(target).st_mode)
    elif req["baseHash"] is not None: err("gone", "The file was deleted or moved since you opened it.")
    tmp = os.path.join(os.path.dirname(target), "." + os.path.basename(target) + ".jarvis-%d.tmp" % os.getpid())
    try:
        with open(tmp, "xb") as f: f.write(data)
        if mode is not None: os.chmod(tmp, mode)
        os.replace(tmp, target)
    except Exception as e:
        try: os.unlink(tmp)
        except OSError: pass
        err("io", str(e))
    out({"ok": True})
err("op", "Unknown operation")
`;

const ERRORS: Record<string, (msg: string) => ServiceError> = {
  noproject: (m) => new ServiceError(404, ProblemCode.notFound, "Project folder not found", m),
  notfound: () => notFound(),
  outside: (m) => forbidden(m),
  notdir: () => new ServiceError(400, ProblemCode.badRequest, "Not a folder"),
  notfile: () => new ServiceError(400, ProblemCode.badRequest, "Not a file"),
  toolarge: () => new ServiceError(413, ProblemCode.payloadTooLarge, "File too large"),
  exists: (m) => new ServiceError(409, ProblemCode.conflict, "File exists", m),
  changed: (m) => new ServiceError(409, ProblemCode.conflict, "Changed on the server", m),
  gone: (m) => new ServiceError(409, ProblemCode.conflict, "File is gone", m),
  conflict: (m) => new ServiceError(409, ProblemCode.conflict, "File moved", m),
};

/**
 * A server project's files for the code screen, the "@" menu and the viewers, over the person's
 * own SSH access. Same rules as WorkspaceFs: paths stay inside the project, no .git, secret files
 * are never served and files that control what may run are read-only.
 */
export class RemoteWorkspaceFs {
  constructor(
    private readonly host: string,
    private readonly root: string,
    private readonly run: Run = runProcess,
  ) {}

  private async call<T>(req: Record<string, unknown>): Promise<T> {
    const cmd = `exec python3 -c ${shQuote(SCRIPT)}`;
    const input = JSON.stringify({ ...req, root: this.root, hidden: [".git", ".ds_store"] });
    let r: RunResult;
    try {
      r = await this.run("ssh", sshArgs(this.host, cmd), { timeoutMs: TIMEOUT_MS, input });
    } catch (e) {
      throw new ServiceError(502, ProblemCode.actionFailed, "Couldn't reach the server", (e as Error).message);
    }
    if (r.timedOut) throw new ServiceError(504, ProblemCode.actionFailed, "The server didn't answer", `No answer from ${this.host} in time.`);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(r.stdout.trim().split("\n").pop() ?? "") as Record<string, unknown>;
    } catch {
      const why = r.stderr.trim().split("\n").filter(Boolean).pop() ?? `ssh exited with ${r.code}`;
      throw new ServiceError(502, ProblemCode.actionFailed, "Couldn't read the server's files", why);
    }
    if (typeof body.error === "string") {
      const make = ERRORS[body.error];
      throw make ? make(String(body.message ?? "")) : new ServiceError(502, ProblemCode.actionFailed, "Server error", String(body.message ?? body.error));
    }
    return body as T;
  }

  async list(path: string): Promise<WorkspaceDir> {
    const rel = checkRel(path);
    const { entries } = await this.call<{ entries: Array<WorkspaceEntry & { link: boolean }> }>({ op: "list", rel });
    const shown: WorkspaceEntry[] = entries
      .filter((e) => !isSecretPath(e.path))
      .map(({ link, ...e }) => ({ ...e, ...(link ? { link } : {}) }))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
    return { path: rel, entries: shown };
  }

  async paths(max = EDITOR_PATHS_MAX): Promise<WorkspacePaths> {
    const r = await this.call<WorkspacePaths>({ op: "paths", heavy: [...HEAVY_DIRS], max });
    return { paths: r.paths.filter((p) => !isSecretPath(p)), truncated: r.truncated };
  }

  private async readBytes(path: string, max: number): Promise<{ rel: string; realRel: string; bytes: Buffer; size: number; mtime: number }> {
    const rel = checkRel(path);
    if (!rel) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    const r = await this.call<{ realRel: string; size: number; mtime: number; b64: string }>({ op: "read", rel, max });
    refuseRealRel(r.realRel);
    return { rel, realRel: r.realRel, bytes: Buffer.from(r.b64, "base64"), size: r.size, mtime: r.mtime };
  }

  async read(path: string): Promise<WorkspaceFileContent> {
    const f = await this.readBytes(path, EDITOR_FILE_MAX_BYTES).catch((e: unknown) => {
      if (e instanceof ServiceError && e.status === 413) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files up to 1 MB open in the editor.");
      throw e;
    });
    const content = decodeText(f.bytes);
    if (content === null) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary file", "Only text files open in the editor.");
    const readOnly = readOnlyReason(f.rel) ?? readOnlyReason(f.realRel);
    return { path: f.rel, content, size: f.size, modifiedAt: new Date(f.mtime * 1000).toISOString(), hash: hashOf(f.bytes), ...(readOnly ? { readOnly } : {}) };
  }

  async raw(path: string): Promise<{ path: string; bytes: Buffer }> {
    const f = await this.readBytes(path, VIEWER_FILE_MAX_BYTES);
    return { path: f.rel, bytes: f.bytes };
  }

  async write(path: string, content: string, baseHash: string | null): Promise<WorkspaceFileContent> {
    const rel = checkRel(path);
    if (!rel) throw new ServiceError(400, ProblemCode.badRequest, "Not a file");
    const bytes = Buffer.from(content, "utf8");
    if (bytes.length > EDITOR_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files up to 1 MB can be saved from the editor.");
    if (content.includes("\0")) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary content", "Only text can be saved from the editor.");
    const reason = readOnlyReason(rel);
    if (reason) throw forbidden(reason);
    // Where the save really lands (through links), checked here before anything is written.
    const target = await this.call<{ exists: boolean; realRel: string }>({ op: "resolve", rel });
    refuseRealRel(target.realRel);
    const realReason = readOnlyReason(target.realRel);
    if (realReason) throw forbidden(realReason);
    if (target.exists) {
      const current = await this.readBytes(rel, EDITOR_FILE_MAX_BYTES);
      if (decodeText(current.bytes) === null) throw new ServiceError(415, ProblemCode.unsupportedMediaType, "Binary file", "Only text files can be saved from the editor.");
    }
    await this.call({ op: "write", realRel: target.realRel, b64: bytes.toString("base64"), baseHash });
    return this.read(rel);
  }
}
