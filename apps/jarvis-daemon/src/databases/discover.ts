import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync, type Dirent } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import type { DbEngine } from "@superskill/protocol";

/**
 * Database connections written down in a project: connection strings and DB_* / PG* groups in
 * .env files, database services in docker-compose files, and SQLite files. Runs on the hub;
 * passwords found here go straight into the vault on import and never to the app.
 */
export interface FoundConnection {
  engine: DbEngine;
  host: string | null;
  port: number | null;
  user: string | null;
  database: string | null;
  /** sqlite: absolute path. */
  file: string | null;
  /** A full connection string, as written. */
  url: string | null;
  password: string | null;
  /** Project-relative file the entry came from. */
  rel: string;
  /** The entry in it: an env key, a compose service, or the file itself. */
  key: string;
}

const SKIP_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".turbo", ".cache", "coverage", "vendor", "venv", ".venv", "env", "__pycache__", "target", ".idea", ".vscode", "Pods", "DerivedData", ".gradle", "tmp", ".terraform"]);
const MAX_DEPTH = 4;
const MAX_ENTRIES = 8000;
const MAX_TEXT_BYTES = 256 * 1024;

const ENV_FILE = /^\.env(\.[\w.-]+)?$/;
/** Templates hold placeholders, not real logins. */
const ENV_TEMPLATE = /\.(example|sample|template|dist|defaults?|tmpl|tpl)$/i;
const COMPOSE_FILE = /^(docker-)?compose(\.[\w-]+)?\.ya?ml$/i;
const SQLITE_FILE = /\.(db|sqlite|sqlite3|db3)$/i;
const SQLITE_HEADER = "SQLite format 3\0";

const SCHEMES: [RegExp, Exclude<DbEngine, "sqlite">][] = [
  [/^postgres(ql)?:\/\//i, "postgres"],
  [/^(mysql|mariadb):\/\//i, "mysql"],
  [/^mongodb(\+srv)?:\/\//i, "mongodb"],
];
const DEFAULT_PORT: Record<Exclude<DbEngine, "sqlite">, number> = { postgres: 5432, mysql: 3306, mongodb: 27017 };

export const engineOfUrl = (url: string): Exclude<DbEngine, "sqlite"> | null => SCHEMES.find(([re]) => re.test(url))?.[1] ?? null;

/** KEY=value pairs of a dotenv file (export prefix, quotes, comments, ${VAR} from earlier lines). */
export function parseEnv(text: string, outer: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*(.*)$/.exec(raw);
    if (!m) continue;
    let v = m[2]!.trim();
    const q = v[0];
    if ((q === '"' || q === "'" || q === "`") && v.indexOf(q, 1) > 0) v = v.slice(1, v.indexOf(q, 1));
    else v = v.replace(/\s+#.*$/, "").trim();
    if (q !== "'") v = expand(v, { ...outer, ...out });
    out[m[1]!] = v;
  }
  return out;
}

/** ${VAR}, ${VAR:-default}, ${VAR-default} and $VAR, from vars; unknown ones become "" (or the default). */
export function expand(v: string, vars: Record<string, string>): string {
  return v.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::?-([^}]*))?\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, a: string | undefined, def: string | undefined, b: string | undefined) => {
    const name = (a ?? b)!;
    const val = vars[name];
    return val !== undefined && val !== "" ? val : (def ?? "");
  });
}

const num = (s: string | undefined): number | null => (s && /^\d{1,5}$/.test(s) && Number(s) > 0 && Number(s) < 65536 ? Number(s) : null);
const blank = (s: string | undefined): string | null => (s && s.trim() ? s.trim() : null);

/** Connections in one env file's variables. */
export function fromEnv(vars: Record<string, string>, rel: string): FoundConnection[] {
  const out: FoundConnection[] = [];
  const used = new Set<string>();
  for (const [k, v] of Object.entries(vars)) {
    const engine = engineOfUrl(v);
    if (!engine || /[<>]|\bUSER(NAME)?:PASS(WORD)?@|johndoe|your[-_]?password/i.test(v)) continue;
    out.push({ engine, host: null, port: null, user: null, database: null, file: null, url: v, password: null, rel, key: k });
    used.add(k);
  }
  const group = (key: string, engine: Exclude<DbEngine, "sqlite"> | null, f: { host?: string; port?: string; user?: string; password?: string; database?: string }) => {
    if (!engine || !blank(f.host) || f.host?.includes("://")) return;
    out.push({ engine, host: blank(f.host), port: num(f.port), user: blank(f.user), database: blank(f.database), file: null, url: null, password: blank(f.password), rel, key });
  };
  // Laravel / generic DB_*.
  if (vars.DB_HOST !== undefined && !used.has("DB_HOST")) {
    const c = (vars.DB_CONNECTION ?? vars.DB_DRIVER ?? vars.DB_ENGINE ?? vars.DB_DIALECT ?? "").toLowerCase();
    const port = num(vars.DB_PORT);
    const engine = /pg|postgres/.test(c) ? "postgres" : /mysql|maria/.test(c) ? "mysql" : /mongo/.test(c) ? "mongodb" : port === 5432 ? "postgres" : port === 3306 ? "mysql" : port === 27017 ? "mongodb" : null;
    group("DB_HOST", engine, { host: vars.DB_HOST, port: vars.DB_PORT, user: vars.DB_USERNAME ?? vars.DB_USER, password: vars.DB_PASSWORD ?? vars.DB_PASS, database: vars.DB_DATABASE ?? vars.DB_NAME });
  }
  group("PGHOST", vars.PGHOST !== undefined ? "postgres" : null, { host: vars.PGHOST, port: vars.PGPORT, user: vars.PGUSER, password: vars.PGPASSWORD, database: vars.PGDATABASE });
  group("POSTGRES_HOST", vars.POSTGRES_HOST !== undefined ? "postgres" : null, { host: vars.POSTGRES_HOST, port: vars.POSTGRES_PORT, user: vars.POSTGRES_USER, password: vars.POSTGRES_PASSWORD, database: vars.POSTGRES_DB ?? vars.POSTGRES_DATABASE });
  group("MYSQL_HOST", vars.MYSQL_HOST !== undefined ? "mysql" : null, { host: vars.MYSQL_HOST, port: vars.MYSQL_PORT, user: vars.MYSQL_USER, password: vars.MYSQL_PASSWORD, database: vars.MYSQL_DATABASE });
  return out;
}

interface Block {
  key: string;
  lines: string[];
}
const indentOf = (l: string) => l.length - l.trimStart().length;
const unquote = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, "$2");

/** The children of a YAML mapping, by indentation (enough for compose files; no anchors or flow maps). */
function children(lines: string[]): Block[] {
  const real = lines.filter((l) => l.trim() && !l.trimStart().startsWith("#"));
  if (!real.length) return [];
  const base = Math.min(...real.map(indentOf));
  const out: Block[] = [];
  for (const l of real) {
    const m = indentOf(l) === base && !l.trimStart().startsWith("-") ? /^\s*([^\s:#][^:#]*?)\s*:(.*)$/.exec(l) : null;
    if (m) out.push({ key: unquote(m[1]!), lines: m[2]!.trim() ? [`${" ".repeat(base + 2)}${m[2]!.trim()}`] : [] });
    else if (out.length) out[out.length - 1]!.lines.push(l);
  }
  return out;
}

/** Database services a compose file publishes on this machine. */
export function fromCompose(text: string, rel: string, env: Record<string, string>): FoundConnection[] {
  const top = children(text.split(/\r?\n/));
  const services = top.find((b) => b.key === "services");
  if (!services) return [];
  const out: FoundConnection[] = [];
  for (const svc of children(services.lines)) {
    const props = children(svc.lines);
    const value = (k: string) => {
      const b = props.find((p) => p.key === k);
      return b && b.lines.length === 1 && !b.lines[0]!.trim().startsWith("-") ? unquote(expand(b.lines[0]!.trim(), env)) : null;
    };
    const image = (value("image") ?? "").toLowerCase();
    const engine: Exclude<DbEngine, "sqlite"> | null = /(^|\/)(postgres|postgis|timescaledb|pgvector)|supabase\/postgres/.test(image) ? "postgres" : /(^|\/)(mysql|mariadb)/.test(image) ? "mysql" : /(^|\/)mongo(:|$|db)/.test(image) ? "mongodb" : null;
    if (!engine) continue;
    const vars: Record<string, string> = {};
    for (const l of props.find((p) => p.key === "environment")?.lines ?? []) {
      const t = l.trim();
      const item = /^-\s*(.+)$/.exec(t);
      const kv = item ? /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(unquote(item[1]!)) : /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(t);
      if (kv) vars[kv[1]!] = unquote(expand(unquote(kv[2]!), env));
    }
    const inner = DEFAULT_PORT[engine];
    let port: number | null = null;
    for (const l of props.find((p) => p.key === "ports")?.lines ?? []) {
      const m = /^-\s*(.+)$/.exec(l.trim());
      const parts = m ? unquote(expand(unquote(m[1]!), env)).replace(/\/(tcp|udp)$/, "").split(":") : [];
      if (parts.length >= 2 && num(parts[parts.length - 1]) === inner) port = num(parts[parts.length - 2]) ?? port;
      else if (parts.length === 1 && num(parts[0]) === inner) port = inner;
    }
    if (port === null) continue; // not reachable from this machine
    const f =
      engine === "postgres"
        ? { user: vars.POSTGRES_USER || "postgres", password: vars.POSTGRES_PASSWORD, database: vars.POSTGRES_DB || vars.POSTGRES_USER || "postgres" }
        : engine === "mysql"
          ? vars.MYSQL_USER || vars.MARIADB_USER
            ? { user: vars.MYSQL_USER || vars.MARIADB_USER, password: vars.MYSQL_PASSWORD || vars.MARIADB_PASSWORD, database: vars.MYSQL_DATABASE || vars.MARIADB_DATABASE }
            : { user: "root", password: vars.MYSQL_ROOT_PASSWORD || vars.MARIADB_ROOT_PASSWORD, database: vars.MYSQL_DATABASE || vars.MARIADB_DATABASE }
          : { user: vars.MONGO_INITDB_ROOT_USERNAME, password: vars.MONGO_INITDB_ROOT_PASSWORD, database: vars.MONGO_INITDB_DATABASE };
    out.push({ engine, host: "localhost", port, user: blank(f.user), database: blank(f.database), file: null, url: null, password: blank(f.password), rel, key: svc.key });
  }
  return out;
}

function readText(path: string): string | null {
  try {
    const st = statSync(path);
    return st.isFile() && st.size <= MAX_TEXT_BYTES ? readFileSync(path, "utf8") : null;
  } catch {
    return null;
  }
}

function isSqlite(path: string): boolean {
  let fd: number | null = null;
  try {
    if (statSync(path).size < 100) return false;
    fd = openSync(path, "r");
    const buf = Buffer.alloc(16);
    readSync(fd, buf, 0, 16, 0);
    return buf.toString("latin1") === SQLITE_HEADER;
  } catch {
    return false;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** Every connection written down in one project folder (bounded walk; build and dependency folders skipped). */
export function scanProject(root: string): FoundConnection[] {
  const envFiles: string[] = [];
  const composeFiles: string[] = [];
  const sqliteFiles: string[] = [];
  let seen = 0;
  const walk = (dir: string, depth: number) => {
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (++seen > MAX_ENTRIES) return;
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < MAX_DEPTH && !SKIP_DIRS.has(e.name) && !(e.name.startsWith(".") && e.name !== ".devcontainer")) walk(p, depth + 1);
      } else if (e.isFile()) {
        if (ENV_FILE.test(e.name) && !ENV_TEMPLATE.test(e.name)) envFiles.push(p);
        else if (COMPOSE_FILE.test(e.name)) composeFiles.push(p);
        else if (SQLITE_FILE.test(e.name)) sqliteFiles.push(p);
      }
    }
  };
  walk(root, 0);

  const out: FoundConnection[] = [];
  const envByDir = new Map<string, Record<string, string>>();
  for (const f of envFiles.sort()) {
    const text = readText(f);
    if (text === null) continue;
    const vars = parseEnv(text);
    if (basename(f) === ".env") envByDir.set(dirname(f), vars);
    out.push(...fromEnv(vars, relative(root, f)));
  }
  for (const f of composeFiles.sort()) {
    const text = readText(f);
    if (text !== null) out.push(...fromCompose(text, relative(root, f), envByDir.get(dirname(f)) ?? {}));
  }
  for (const f of sqliteFiles.sort()) {
    if (isSqlite(f)) out.push({ engine: "sqlite", host: null, port: null, user: null, database: null, file: f, url: null, password: null, rel: relative(root, f), key: basename(f) });
  }
  return out;
}
