import type { DbColumn, DbDatabaseList, DbObjectTree, DbResult, DbSslMode } from "@superskill/protocol";

/** Everything needed to open a connection, secrets already taken out of the vault. */
export interface ConnectionSpec {
  host: string | null;
  port: number | null;
  user: string | null;
  password: string | null;
  /** The database this adapter works in (null: the server's default). */
  database: string | null;
  /** sqlite: the file, already checked. */
  file: string | null;
  ssl: DbSslMode;
  /** A full connection string, used instead of host/port/user/password. */
  url: string | null;
}

export interface RunOptions {
  limit: number;
  timeoutMs: number;
  /** False: the adapter also makes the engine refuse writes (read-only transaction or file). */
  write: boolean;
}

export interface BrowseOptions {
  schema: string | null;
  object: string;
  offset: number;
  limit: number;
  /** Already checked against the object's columns. */
  sort: string | null;
  dir: "asc" | "desc";
  timeoutMs: number;
}

/** One engine, bound to one database. Errors are thrown as they come from the driver. */
export interface DbAdapter {
  /** The server's version line. */
  test(): Promise<string | null>;
  databases(): Promise<DbDatabaseList>;
  objects(): Promise<DbObjectTree>;
  columns(schema: string | null, object: string): Promise<DbColumn[]>;
  rows(o: BrowseOptions): Promise<DbResult>;
  run(query: string, o: RunOptions): Promise<DbResult>;
  close(): Promise<void>;
}

/** How long metadata lookups (lists, columns, counts) may take. */
export const META_TIMEOUT_MS = 15_000;
/** Tables at most this big (by the engine's estimate) are counted exactly when browsed. */
export const EXACT_COUNT_BELOW = 50_000;
/** How long opening a connection may take. */
export const CONNECT_TIMEOUT_MS = 10_000;
