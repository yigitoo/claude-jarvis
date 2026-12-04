import type { Hono } from "hono";
import { IdSchema } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { param } from "../validate.js";

export function registerDevices(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("devices");
  app.on(list.method, list.path, (c) => {
    const me = c.get("device").id;
    return c.json(d.devices.list().map((x) => d.devices.toPublic(x, me)));
  });

  // Any paired device may revoke any device (e.g. revoke a stolen phone from the laptop).
  const revoke = routeOf("revokeDevice");
  app.on(revoke.method, revoke.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.devices.revoke(id)) throw notFound(`Device ${id}`);
    d.streams.closeDevice(id);
    return c.body(null, 204);
  });
}
