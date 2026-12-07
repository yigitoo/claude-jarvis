import { mkdirSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DbConnectionSchema, DiscoveredDbConnectionSchema, ImportDbConnectionsResponseSchema, VaultSecretSchema } from "@superskill/protocol";
import { z } from "zod";
import { createContainer } from "../src/daemon/container.js";
import { expand, fromCompose, fromEnv, parseEnv, scanProject } from "../src/databases/discover.js";
import { createApp } from "../src/http/app.js";
import { FakeAdapter, body, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

describe("reading env files", () => {
  it("parses quotes, comments, export and ${VAR} expansion", () => {
    const v = parseEnv(['export A=1', 'B="two words" # note', "C='${A}' ", "D=${A}-${MISSING:-x}", "# E=no", "F=plain # trailing"].join("\n"));
    expect(v).toEqual({ A: "1", B: "two words", C: "${A}", D: "1-x", F: "plain" });
    expect(expand("$A/${B:-d}", { A: "a" })).toBe("a/d");
  });

  it("finds connection strings and DB_* / PG* groups, skipping placeholders", () => {
    const found = fromEnv(
      parseEnv(["DATABASE_URL=postgresql://app:s3cret@localhost:5433/shop?schema=public", "MONGO_URL=mongodb+srv://u:p@cluster0.x.mongodb.net/app", "EXAMPLE_URL=postgres://USER:PASSWORD@host/db", "DB_CONNECTION=mysql", "DB_HOST=127.0.0.1", "DB_PORT=3306", "DB_DATABASE=blog", "DB_USERNAME=root", "DB_PASSWORD=pw", "PGHOST=db.internal", "PGUSER=me", "PGDATABASE=x", "REDIS_URL=redis://localhost"].join("\n")),
      ".env",
    );
    expect(found.map((f) => [f.engine, f.key])).toEqual([
      ["postgres", "DATABASE_URL"],
      ["mongodb", "MONGO_URL"],
      ["mysql", "DB_HOST"],
      ["postgres", "PGHOST"],
    ]);
    expect(found[2]).toMatchObject({ host: "127.0.0.1", port: 3306, user: "root", password: "pw", database: "blog" });
  });

  it("guesses the engine of DB_* from the port when DB_CONNECTION is missing", () => {
    expect(fromEnv({ DB_HOST: "h", DB_PORT: "5432" }, ".env")[0]?.engine).toBe("postgres");
    expect(fromEnv({ DB_HOST: "h" }, ".env")).toEqual([]);
  });
});

describe("reading compose files", () => {
  const compose = `
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: \${DB_PASS:-devpass}
      POSTGRES_DB: shop
    ports:
    - "5433:5432"
  mysql:
    image: "mariadb:11"
    environment:
      - MARIADB_ROOT_PASSWORD=rootpw
      - MARIADB_DATABASE=blog
    ports:
      - 127.0.0.1:3307:3306
  cache:
    image: redis:7
    ports: ["6379:6379"]
  hidden:
    image: mongo:7
`;
  it("finds published database services with their logins", () => {
    const found = fromCompose(compose, "docker-compose.yml", { DB_PASS: "fromenv" });
    expect(found).toEqual([
      { engine: "postgres", host: "localhost", port: 5433, user: "app", password: "fromenv", database: "shop", file: null, url: null, rel: "docker-compose.yml", key: "db" },
      { engine: "mysql", host: "localhost", port: 3307, user: "root", password: "rootpw", database: "blog", file: null, url: null, rel: "docker-compose.yml", key: "mysql" },
    ]);
  });

  it("uses the default in ${VAR:-x} when the .env has none", () => {
    expect(fromCompose(compose, "c.yml", {})[0]?.password).toBe("devpass");
  });
});

function project(root: string) {
  mkdirSync(join(root, "apps", "api"), { recursive: true });
  mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
  mkdirSync(join(root, "prisma"), { recursive: true });
  writeFileSync(join(root, ".env"), "DATABASE_URL=postgres://app:s3cret@localhost:5433/shop\nDB_PASS=frompw\n");
  writeFileSync(join(root, ".env.example"), "DATABASE_URL=postgres://real:looking@localhost/db\n");
  writeFileSync(join(root, "apps", "api", ".env.local"), "MYSQL_HOST=localhost\nMYSQL_USER=api\nMYSQL_PASSWORD=apipw\nMYSQL_DATABASE=api\n");
  writeFileSync(join(root, "node_modules", "pkg", ".env"), "DATABASE_URL=postgres://x:y@z/w\n");
  writeFileSync(join(root, "compose.yaml"), "services:\n  pg:\n    image: postgres\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASS}\n    ports:\n      - 5434:5432\n");
  const db = new DatabaseSync(join(root, "prisma", "dev.db"));
  db.exec("CREATE TABLE t (id INTEGER)");
  db.close();
  writeFileSync(join(root, "notes.db"), "not a database, just text that is long enough to pass the size check".repeat(3));
}

describe("scanning a project", () => {
  it("collects env, compose and sqlite entries and skips templates and dependencies", () => {
    const t = tmpDir();
    cleanups.push(() => t.cleanup());
    project(t.dir);
    const found = scanProject(t.dir);
    expect(found.map((f) => `${f.rel}|${f.key}|${f.engine}`).sort()).toEqual([".env|DATABASE_URL|postgres", "apps/api/.env.local|MYSQL_HOST|mysql", "compose.yaml|pg|postgres", "prisma/dev.db|dev.db|sqlite"]);
    expect(found.find((f) => f.key === "pg")?.password).toBe("frompw");
  });
});

describe("discover and import over HTTP", () => {
  function setup() {
    const t = tmpDir();
    const home = join(t.dir, "home");
    const container = createContainer({ home, adapters: [new FakeAdapter(async function* () {})], adminSecret: null, startSchedules: false, captureLogs: false });
    const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub.tail.ts.net" });
    const as = (user: string) => {
      const { token } = container.deps.devices.create(`${user}'s phone`, user);
      return (method: string, path: string, payload?: unknown) =>
        app.request(path, { method, headers: { Authorization: `Bearer ${token}`, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    };
    const root = join(t.dir, "shop");
    mkdirSync(root);
    project(root);
    const ws = container.config.addWorkspace(root, "Shop");
    container.deps.access.created(ws.id, "yigit");
    cleanups.push(async () => {
      await container.shutdown();
      t.cleanup();
    });
    return { yigit: as("yigit"), efe: as("efe") };
  }
  const List = z.array(DiscoveredDbConnectionSchema);

  it("lists what the user's projects hold without any secret, and imports into the vault", async () => {
    const { yigit, efe } = setup();
    const res = await yigit("GET", "/v1/databases/discovered");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("s3cret");
    expect(text).not.toContain("apipw");
    expect(text).not.toContain("frompw");
    const list = List.parse(JSON.parse(text));
    expect(list.map((c) => c.name).sort()).toEqual(["Shop api", "Shop dev", "Shop postgres", "Shop shop"]);
    const pg = list.find((c) => c.source === ".env · DATABASE_URL")!;
    expect(pg).toMatchObject({ engine: "postgres", host: "localhost", port: 5433, user: "app", database: "shop", hasPassword: true, added: false, urlRedacted: "postgres://app:•••@localhost:5433/shop" });

    // Someone who is not in the project sees nothing and cannot import its entries.
    expect(await body(efe("GET", "/v1/databases/discovered"), List)).toEqual([]);
    const theirs = await body(efe("POST", "/v1/databases/import", { ids: [pg.id] }), ImportDbConnectionsResponseSchema);
    expect(theirs).toEqual({ imported: [], failed: [{ id: pg.id, error: expect.any(String) }] });

    const imp = await body(yigit("POST", "/v1/databases/import", { ids: list.map((c) => c.id) }), ImportDbConnectionsResponseSchema);
    expect(imp.failed).toEqual([]);
    expect(imp.imported).toHaveLength(4);
    const saved = await body(yigit("GET", "/v1/databases"), z.array(DbConnectionSchema));
    expect(saved.find((c) => c.name === "Shop shop")).toMatchObject({ urlRedacted: "postgres://app:•••@localhost:5433/shop", allowWrites: false });
    expect(saved.find((c) => c.engine === "sqlite")?.file).toMatch(/prisma[/\\]dev\.db$/);
    const vault = await body(yigit("GET", "/v1/vault"), z.array(VaultSecretSchema));
    expect(vault.map((s) => s.kind).sort()).toEqual(["connection-string", "password", "password"]);

    // Now they show as added, and importing again does nothing.
    const again = await body(yigit("GET", "/v1/databases/discovered"), List);
    expect(again.filter((c) => !c.added)).toEqual([]);
    const twice = await body(yigit("POST", "/v1/databases/import", { ids: [pg.id] }), ImportDbConnectionsResponseSchema);
    expect(twice).toEqual({ imported: [], failed: [{ id: pg.id, error: "Already saved" }] });
  });

  it("rejects an empty or oversized pick", async () => {
    const { yigit } = setup();
    expect((await yigit("POST", "/v1/databases/import", { ids: [] })).status).toBe(422);
  });
});
