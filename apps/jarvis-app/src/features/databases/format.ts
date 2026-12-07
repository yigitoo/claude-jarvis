import type { DbConnection, DbEngine, DbHistoryEntry } from "@superskill/protocol";

export const ENGINE_LABEL: Record<DbEngine, string> = { postgres: "PostgreSQL", mysql: "MySQL", mongodb: "MongoDB", sqlite: "SQLite" };
export const DEFAULT_PORT: Record<Exclude<DbEngine, "sqlite">, number> = { postgres: 5432, mysql: 3306, mongodb: 27017 };

/** Where a connection points, in one short line. */
export function connectionWhere(c: DbConnection): string {
  if (c.engine === "sqlite") return c.file ?? "";
  if (c.urlRedacted && !c.host) return c.urlRedacted;
  const host = c.host ? `${c.host}${c.port ? `:${c.port}` : ""}` : "";
  return [c.user ? `${c.user}@${host}` : host, c.database].filter(Boolean).join(" / ");
}

/** A cell as one line of text for the grid (the full value is in the cell's detail view). */
export function cellText(v: unknown, max = 200): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "string") return v.length > max ? `${v.slice(0, max)}…` : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  const s = compactJson(v);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

/** Extended JSON wrappers ({"$oid": …}, {"$date": …}) shown as their value. */
export function compactJson(v: unknown): string {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const keys = Object.keys(v);
    if (keys.length === 1) {
      const k = keys[0]!;
      const inner = (v as Record<string, unknown>)[k];
      if (k === "$oid" && typeof inner === "string") return `ObjectId(${inner})`;
      if (k === "$date") return typeof inner === "string" ? inner : JSON.stringify(inner);
      if ((k === "$numberLong" || k === "$numberDecimal") && typeof inner === "string") return inner;
    }
  }
  return JSON.stringify(v);
}

export const isNull = (v: unknown): boolean => v === null || v === undefined;
export const isNumeric = (v: unknown): boolean => typeof v === "number" || (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && v.length < 40);

/** A starter query for a table or collection, in the engine's language. */
export function starterQuery(engine: DbEngine, object: string | null, schema: string | null, limit = 100): string {
  if (engine === "mongodb") return JSON.stringify({ collection: object ?? "collection", op: "find", filter: {}, limit }, null, 2);
  if (!object) return engine === "mysql" ? "SHOW TABLES;" : engine === "sqlite" ? "SELECT name FROM sqlite_schema WHERE type = 'table';" : "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema');";
  const q = (s: string) => (engine === "mysql" ? `\`${s.replace(/`/g, "``")}\`` : `"${s.replace(/"/g, '""')}"`);
  const plain = (s: string) => /^[a-z_][a-z0-9_]*$/.test(s);
  const name = (s: string) => (plain(s) ? s : q(s));
  const target = schema && engine === "postgres" && schema !== "public" ? `${name(schema)}.${name(object)}` : name(object);
  return `SELECT *\nFROM ${target}\nLIMIT ${limit};`;
}

/** How many rows, in words. */
export function rowsLabel(n: number, truncated = false): string {
  const s = `${n.toLocaleString()} ${n === 1 ? "row" : "rows"}`;
  return truncated ? `First ${s}` : s;
}

export function durationLabel(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

/** The history entry's query in one line. */
export const historyLine = (h: DbHistoryEntry): string => h.query.replace(/\s+/g, " ").trim();

/** The grid as tab-separated text (pastes into a spreadsheet). */
export function toTsv(columns: readonly { name: string }[], rows: readonly unknown[][]): string {
  const cell = (v: unknown) => (isNull(v) ? "" : typeof v === "string" ? v : compactJson(v)).replace(/[\t\n\r]+/g, " ");
  return [columns.map((c) => c.name).join("\t"), ...rows.map((r) => r.map(cell).join("\t"))].join("\n");
}
