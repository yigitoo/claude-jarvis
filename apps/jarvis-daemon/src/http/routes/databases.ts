import type { Hono } from "hono";
import {
  CreateVaultSecretRequestSchema,
  DbObjectQuerySchema,
  DbQueryRequestSchema,
  DbRowsQuerySchema,
  IdSchema,
  PatchDbConnectionRequestSchema,
  PatchVaultSecretRequestSchema,
  RevealVaultSecretRequestSchema,
  SaveDbConnectionRequestSchema,
  ImportDbConnectionsRequestSchema,
} from "@superskill/protocol";
import { z } from "zod";
import type { HttpDeps } from "../deps.js";
import { routeOf, type RouteKey } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

type Ctx = { get: (k: "device") => { userId: string } };
const me = (c: Ctx): string => c.get("device").userId;

/**
 * Databases and the vault. Everything is the caller's own: another user's connection or secret
 * answers 404 like one that doesn't exist. No route returns a secret's value.
 */
export function registerDatabases(app: Hono<AppEnv>, d: HttpDeps): void {
  const on = (key: RouteKey, handler: Parameters<typeof app.on>[2]) => {
    const r = routeOf(key);
    app.on(r.method, r.path, handler);
  };
  const id = (c: Parameters<Parameters<typeof app.on>[2]>[0]) => param(c, "id", IdSchema);

  // /test before /:id routes so "test" is never taken for an id.
  on("testDbDraft", async (c) => c.json(await d.databases.testDraft(me(c), await jsonBody(c, SaveDbConnectionRequestSchema))));
  on("discoverDbConnections", (c) => c.json(d.databases.discover(me(c))));
  on("importDbConnections", async (c) => {
    const res = d.databases.importDiscovered(me(c), (await jsonBody(c, ImportDbConnectionsRequestSchema)).ids);
    if (res.imported.length) {
      d.changed(me(c), "databases", null);
      d.changed(me(c), "vault", null);
    }
    return c.json(res);
  });
  on("listDbConnections", (c) => c.json(d.databases.list(me(c))));
  on("createDbConnection", async (c) => {
    const conn = d.databases.create(me(c), await jsonBody(c, SaveDbConnectionRequestSchema));
    d.changed(me(c), "databases", conn.id);
    d.changed(me(c), "vault", null);
    return c.json(conn, 201);
  });
  on("patchDbConnection", async (c) => {
    const conn = d.databases.update(me(c), id(c), await jsonBody(c, PatchDbConnectionRequestSchema));
    d.changed(me(c), "databases", conn.id);
    d.changed(me(c), "vault", null);
    return c.json(conn);
  });
  on("deleteDbConnection", (c) => {
    const connId = id(c);
    d.databases.delete(me(c), connId);
    d.changed(me(c), "databases", connId);
    d.changed(me(c), "vault", null);
    return c.body(null, 204);
  });
  on("testDbConnection", async (c) => c.json(await d.databases.test(me(c), id(c))));
  on("dbDatabases", async (c) => c.json(await d.databases.databases(me(c), id(c))));
  on("dbObjects", async (c) => c.json(await d.databases.objects(me(c), id(c), query(c, z.object({ database: z.string().max(200).optional() })).database)));
  on("dbColumns", async (c) => c.json(await d.databases.columns(me(c), id(c), query(c, DbObjectQuerySchema))));
  on("dbRows", async (c) => c.json(await d.databases.rows(me(c), id(c), query(c, DbRowsQuerySchema))));
  on("dbQuery", async (c) => {
    const connId = id(c);
    const out = await d.databases.query(me(c), connId, await jsonBody(c, DbQueryRequestSchema));
    if (out.kind === "result") d.changed(me(c), "databases", connId);
    return c.json(out);
  });
  on("dbHistory", (c) => c.json(d.databases.history(me(c), id(c))));
  on("clearDbHistory", (c) => {
    const connId = id(c);
    d.databases.clearHistory(me(c), connId);
    d.changed(me(c), "databases", connId);
    return c.body(null, 204);
  });

  on("listVaultSecrets", (c) => c.json(d.vault.list(me(c))));
  on("createVaultSecret", async (c) => {
    const s = d.vault.create(me(c), await jsonBody(c, CreateVaultSecretRequestSchema));
    d.changed(me(c), "vault", s.id);
    return c.json(s, 201);
  });
  on("patchVaultSecret", async (c) => {
    const secretId = id(c);
    const s = d.vault.update(me(c), secretId, await jsonBody(c, PatchVaultSecretRequestSchema));
    // A new value: connections using it reconnect with it.
    for (const conn of s.usedBy) d.databases.reconnect(me(c), conn.id);
    d.changed(me(c), "vault", s.id);
    return c.json(s);
  });
  // Plaintext for you, after the app's confirmation. The audit log records each one (route, device, id).
  on("revealVaultSecret", async (c) => {
    const secretId = id(c);
    await jsonBody(c, RevealVaultSecretRequestSchema);
    c.header("Cache-Control", "no-store");
    return c.json(d.vault.revealItem(me(c), secretId));
  });
  on("vaultTotp", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json(d.vault.totp(me(c), id(c)));
  });
  on("deleteVaultSecret", (c) => {
    const secretId = id(c);
    d.vault.delete(me(c), secretId);
    d.changed(me(c), "vault", secretId);
    return c.body(null, 204);
  });
}
