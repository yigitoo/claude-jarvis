import type { DbEngine } from "@superskill/protocol";
import { MongoAdapter, mongoUrlAndOptions, type MongoModuleLike } from "./adapters/mongodb.js";
import { MysqlAdapter, mysqlPoolConfig, type MysqlPoolFactory } from "./adapters/mysql.js";
import { PostgresAdapter, pgPoolConfig, type PgPoolFactory } from "./adapters/postgres.js";
import { SqliteAdapter, workerSqliteRunner, type SqliteRunner } from "./adapters/sqlite.js";
import type { ConnectionSpec, DbAdapter } from "./adapters/types.js";

/** Where each engine's driver comes from; tests pass fakes. Loaded on first use only. */
export interface DbDrivers {
  postgres(): Promise<PgPoolFactory>;
  mysql(): Promise<MysqlPoolFactory>;
  mongodb(): Promise<MongoModuleLike>;
  sqlite: SqliteRunner;
}

export const realDrivers: DbDrivers = {
  async postgres() {
    const pg = (await import("pg")).default;
    return (config) => new pg.Pool(config) as unknown as ReturnType<PgPoolFactory>;
  },
  async mysql() {
    const mysql = await import("mysql2/promise");
    return (config) => mysql.createPool(config) as unknown as ReturnType<MysqlPoolFactory>;
  },
  async mongodb() {
    const m = await import("mongodb");
    return {
      connect: (url, options) => new m.MongoClient(url, options) as unknown as ReturnType<MongoModuleLike["connect"]>,
      EJSON: m.BSON.EJSON,
    };
  },
  sqlite: workerSqliteRunner,
};

/** An adapter for one engine and spec. Nothing connects until the first call. */
export async function createAdapter(engine: DbEngine, spec: ConnectionSpec, drivers: DbDrivers): Promise<DbAdapter> {
  switch (engine) {
    case "postgres":
      return new PostgresAdapter((await drivers.postgres())(pgPoolConfig(spec)));
    case "mysql":
      return new MysqlAdapter((await drivers.mysql())(mysqlPoolConfig(spec)), spec.database);
    case "mongodb": {
      const m = await drivers.mongodb();
      const { url, options } = mongoUrlAndOptions(spec);
      return new MongoAdapter(m.connect(url, options), m.EJSON, spec.database);
    }
    case "sqlite":
      return new SqliteAdapter(spec.file!, drivers.sqlite);
  }
}
