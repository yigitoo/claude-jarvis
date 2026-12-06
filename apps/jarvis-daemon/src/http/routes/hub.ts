import type { Hono } from "hono";
import { IdSchema, ShareToHubRequestSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** The Hub: everyone on this Jarvis sees what was shared; only the sharer takes it off. */
export function registerHub(app: Hono<AppEnv>, d: HttpDeps): void {
  const me = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;

  // Before /v1/hub/:id, which would take "activity" for an id.
  const activity = routeOf("hubActivity");
  app.on(activity.method, activity.path, (c) => c.json(d.hub.activity()));

  const list = routeOf("hubItems");
  app.on(list.method, list.path, (c) => c.json(d.hub.list()));

  const share = routeOf("shareToHub");
  app.on(share.method, share.path, async (c) => c.json(d.hub.share(await jsonBody(c, ShareToHubRequestSchema), me(c)), 201));

  const get = routeOf("hubItem");
  app.on(get.method, get.path, (c) => c.json(d.hub.get(param(c, "id", IdSchema))));

  // Bytes for the viewers, like a project file's: never cached, never run.
  const raw = routeOf("hubItemRaw");
  app.on(raw.method, raw.path, (c) => {
    const file = d.hub.raw(param(c, "id", IdSchema));
    return new Response(new Uint8Array(file.bytes), {
      headers: { "Content-Type": "application/octet-stream", "Content-Length": String(file.bytes.length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
    });
  });

  const del = routeOf("unshareHubItem");
  app.on(del.method, del.path, (c) => {
    d.hub.unshare(param(c, "id", IdSchema), me(c));
    return c.body(null, 204);
  });
}
