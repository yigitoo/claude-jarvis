import type { DbEngine } from "@superskill/protocol";

export type QueryRisk = "low" | "medium" | "high";

/** What a query would do: reads run as they are; writes need the toggle and a confirmation. */
export interface QueryVerdict {
  write: boolean;
  risk: QueryRisk;
  /** Why it is a write, or what makes it risky (shown in the confirmation). */
  reason: string;
  /** One line: the query, whitespace collapsed and clipped. */
  summary: string;
  /** Never runs, writes allowed or not (reaches past the database: other files, extensions). */
  forbidden?: string;
}

const SUMMARY_CHARS = 140;

/**
 * The query with comments removed and every string literal, quoted identifier and dollar-quoted
 * body blanked to a placeholder, so keywords inside them don't count. Statement separators
 * outside them are kept.
 */
export function stripSql(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i]!;
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
    } else if (ch === "#") {
      // MySQL line comment; harmless to treat as one elsewhere (# is not an operator we read).
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
    } else if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
      out += " ";
    } else if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === "\\" && ch === "'") {
          j += 2;
          continue;
        }
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      i = j + 1;
      out += ch === "'" ? " '' " : " _q_ ";
    } else if (ch === "$") {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) {
        const end = sql.indexOf(m[0], i + m[0].length);
        i = end < 0 ? n : end + m[0].length;
        out += " '' ";
      } else {
        out += ch;
        i++;
      }
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

/** Splits on semicolons outside strings and comments; empty statements are dropped. */
export function splitStatements(sql: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let i = 0;
  const n = sql.length;
  const push = (end: number) => {
    const s = sql.slice(start, end).trim();
    if (stripSql(s).trim()) parts.push(s);
  };
  while (i < n) {
    const ch = sql[i]!;
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      while (i < n && sql[i] !== "\n") i++;
    } else if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
    } else if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === "\\" && ch === "'") {
          j += 2;
          continue;
        }
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      i = j + 1;
    } else if (ch === "$" && /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.test(sql.slice(i))) {
      const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i))![0];
      const end = sql.indexOf(tag, i + tag.length);
      i = end < 0 ? n : end + tag.length;
    } else if (ch === ";") {
      push(i);
      start = i + 1;
      i++;
    } else {
      i++;
    }
  }
  push(n);
  return parts;
}

export const summarize = (q: string): string => {
  const one = q.replace(/\s+/g, " ").trim();
  return one.length > SUMMARY_CHARS ? `${one.slice(0, SUMMARY_CHARS - 1)}…` : one;
};

const has = (text: string, word: string): boolean => new RegExp(`\\b${word}\\b`, "i").test(text);

/** PRAGMAs that only report, including the forms called with an argument. */
const READ_PRAGMAS = new Set([
  "table_info", "table_xinfo", "table_list", "index_list", "index_info", "index_xinfo", "foreign_key_list", "foreign_key_check",
  "integrity_check", "quick_check", "database_list", "collation_list", "function_list", "pragma_list", "module_list", "compile_options",
]);

interface StatementVerdict {
  write: boolean;
  risk: QueryRisk;
  reason: string;
  forbidden?: string;
}

const READ: StatementVerdict = { write: false, risk: "low", reason: "Reads only" };

function classifyStatement(stmt: string, engine: DbEngine): StatementVerdict {
  const text = stripSql(stmt).trim();
  const words = text.split(/[\s(]+/).filter(Boolean);
  const first = (words[0] ?? "").toUpperCase();
  const second = (words[1] ?? "").toUpperCase();

  if (engine === "sqlite") {
    if (first === "ATTACH" || first === "DETACH") return { write: true, risk: "high", reason: "Opens another database file", forbidden: "ATTACH and DETACH can open other files on the hub, so they never run here." };
    if (first === "VACUUM" && has(text, "INTO")) return { write: true, risk: "high", reason: "Writes a copy to another file", forbidden: "VACUUM INTO writes a file elsewhere on the hub, so it never runs here." };
    if (/\bload_extension\s*\(/i.test(text)) return { write: true, risk: "high", reason: "Loads native code", forbidden: "Loading SQLite extensions is not allowed." };
  }

  switch (first) {
    case "SELECT":
    case "VALUES":
    case "TABLE": {
      if (has(text, "INTO")) {
        const toFile = /\bINTO\s+(OUTFILE|DUMPFILE)\b/i.test(text);
        return { write: true, risk: toFile ? "high" : "medium", reason: toFile ? "Writes a file on the database server" : "SELECT INTO creates or fills a table" };
      }
      if (/\bFOR\s+(UPDATE|SHARE|NO\s+KEY\s+UPDATE|KEY\s+SHARE)\b/i.test(text) || /\bLOCK\s+IN\s+SHARE\s+MODE\b/i.test(text)) return { write: true, risk: "medium", reason: "Locks rows" };
      return READ;
    }
    case "WITH":
      // A data-modifying CTE hides a write behind WITH.
      if (/\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(text)) return { write: true, risk: "medium", reason: "Changes data inside a WITH clause" };
      if (has(text, "INTO")) return { write: true, risk: "medium", reason: "SELECT INTO creates or fills a table" };
      return READ;
    case "SHOW":
    case "DESCRIBE":
    case "DESC":
      return READ;
    case "EXPLAIN": {
      // EXPLAIN ANALYZE runs the statement; judge what it runs.
      const rest = stmt.replace(/^\s*EXPLAIN\s*(\([^)]*\))?\s*/i, "");
      const analyzes = /^\s*EXPLAIN\s*\([^)]*\bANALY[SZ]E\b/i.test(stmt) || /^ANALY[SZ]E\b/i.test(rest.trim());
      if (!analyzes) return READ;
      const inner = rest.replace(/^\s*ANALY[SZ]E\s*(VERBOSE\s*)?/i, "");
      return inner.trim() ? classifyStatement(inner, engine) : READ;
    }
    case "PRAGMA": {
      if (text.includes("=")) return { write: true, risk: "medium", reason: "Changes a database setting" };
      const name = (/^PRAGMA\s+(?:\w+\.)?(\w+)/i.exec(text)?.[1] ?? "").toLowerCase();
      if (text.includes("(") && !READ_PRAGMAS.has(name)) return { write: true, risk: "medium", reason: "Changes a database setting" };
      return READ;
    }
    case "DROP":
      return { write: true, risk: "high", reason: "Deletes a database object and everything in it" };
    case "TRUNCATE":
      return { write: true, risk: "high", reason: "Deletes every row" };
    case "ALTER":
    case "RENAME":
      return { write: true, risk: "high", reason: "Changes the structure of the database" };
    case "GRANT":
    case "REVOKE":
      return { write: true, risk: "high", reason: "Changes who may do what" };
    case "DELETE":
      return has(text, "WHERE") ? { write: true, risk: "medium", reason: "Deletes rows" } : { write: true, risk: "high", reason: "Deletes every row (no WHERE)" };
    case "UPDATE":
      return has(text, "WHERE") ? { write: true, risk: "medium", reason: "Changes rows" } : { write: true, risk: "high", reason: "Changes every row (no WHERE)" };
    case "INSERT":
    case "REPLACE":
    case "UPSERT":
    case "MERGE":
      return { write: true, risk: "medium", reason: "Adds or changes rows" };
    case "CREATE":
      return { write: true, risk: "medium", reason: `Creates ${second ? second.toLowerCase() : "an object"}` };
    case "COPY":
      if (has(text, "PROGRAM")) return { write: true, risk: "high", reason: "Runs a program on the database server" };
      return { write: true, risk: "medium", reason: "Copies data to or from a file" };
    default:
      return { write: true, risk: "medium", reason: first ? `${first} is not a plain read` : "Not a plain read" };
  }
}

const RANK: Record<QueryRisk, number> = { low: 0, medium: 1, high: 2 };

/** Reads only if every statement reads; the riskiest statement decides the rest. */
export function classifySql(sql: string, engine: DbEngine): QueryVerdict {
  const statements = splitStatements(sql);
  if (!statements.length) return { write: false, risk: "low", reason: "Empty query", summary: "" };
  let worst: StatementVerdict = READ;
  for (const s of statements) {
    const v = classifyStatement(s, engine);
    if (v.forbidden) return { ...v, summary: summarize(sql) };
    if (v.write && (!worst.write || RANK[v.risk] > RANK[worst.risk])) worst = v;
  }
  const many = statements.length > 1 && worst.write ? ` (${statements.length} statements)` : "";
  return { write: worst.write, risk: worst.risk, reason: worst.reason + many, summary: summarize(sql) };
}

export const MONGO_READ_OPS = ["find", "aggregate", "count", "distinct"] as const;
export const MONGO_WRITE_OPS = ["insertOne", "insertMany", "updateOne", "updateMany", "replaceOne", "deleteOne", "deleteMany", "drop"] as const;
export type MongoOp = (typeof MONGO_READ_OPS)[number] | (typeof MONGO_WRITE_OPS)[number];

const isEmptyFilter = (f: unknown): boolean => f === undefined || f === null || (typeof f === "object" && Object.keys(f as object).length === 0);

/** A MongoDB command ({collection, op, ...}) as reads and writes. */
export function classifyMongo(cmd: { collection: string; op: MongoOp; filter?: unknown; pipeline?: unknown[] }): QueryVerdict {
  const summary = summarize(`${cmd.collection}.${cmd.op}`);
  switch (cmd.op) {
    case "find":
    case "count":
    case "distinct":
      return { write: false, risk: "low", reason: "Reads only", summary };
    case "aggregate": {
      const writes = (cmd.pipeline ?? []).some((s) => s && typeof s === "object" && ("$out" in s || "$merge" in s));
      return writes ? { write: true, risk: "high", reason: "$out or $merge writes the results into a collection", summary } : { write: false, risk: "low", reason: "Reads only", summary };
    }
    case "insertOne":
    case "insertMany":
      return { write: true, risk: "medium", reason: "Adds documents", summary };
    case "updateOne":
    case "replaceOne":
      return { write: true, risk: "medium", reason: "Changes a document", summary };
    case "deleteOne":
      return { write: true, risk: "medium", reason: "Deletes a document", summary };
    case "updateMany":
      return isEmptyFilter(cmd.filter) ? { write: true, risk: "high", reason: "Changes every document (empty filter)", summary } : { write: true, risk: "medium", reason: "Changes documents", summary };
    case "deleteMany":
      return isEmptyFilter(cmd.filter) ? { write: true, risk: "high", reason: "Deletes every document (empty filter)", summary } : { write: true, risk: "medium", reason: "Deletes documents", summary };
    case "drop":
      return { write: true, risk: "high", reason: "Deletes the collection and everything in it", summary };
  }
}
