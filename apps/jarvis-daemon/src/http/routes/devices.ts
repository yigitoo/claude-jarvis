import type { Hono } from "hono";
import { IdSchema, PAIR_FRAGMENT_PREFIX, type DevicePairCode, type Me } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { param } from "../validate.js";

export function registerDevices(app: Hono<AppEnv>, d: HttpDeps): void {
  // Your own devices only: someone else's phones are theirs to see and revoke.
  const list = routeOf("devices");
  app.on(list.method, list.path, (c) => {
    const me = c.get("device");
    return c.json(d.devices.list(false, me.userId).map((x) => d.devices.toPublic(x, me.id)));
  });

  // Any of your devices may revoke another of yours (e.g. a stolen phone from the laptop).
  const revoke = routeOf("revokeDevice");
  app.on(revoke.method, revoke.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.devices.revoke(id, c.get("device").userId)) throw notFound(`Device ${id}`);
    d.streams.closeDevice(id);
    d.changed(c.get("device").userId, "devices", id);
    return c.body(null, 204);
  });

  const me = routeOf("me");
  app.on(me.method, me.path, (c) => {
    const user = d.users.get(c.get("device").userId);
    if (!user) throw notFound("User");
    const body: Me = { user, users: d.users.list() };
    return c.json(body);
  });

  // A code that pairs a new phone or computer as you, without the terminal on the hub.
  const code = routeOf("createDevicePairCode");
  app.on(code.method, code.path, (c) => {
    const userId = c.get("device").userId;
    const { code: value, expiresAt } = d.pairing.create(userId);
    const base = (d.config.get().publicUrl ?? new URL(c.req.url).origin).replace(/\/+$/, "");
    d.audit.write({ event: "device.pair_code", deviceId: c.get("device").id, userId, ip: c.get("ip"), taskId: null });
    const body: DevicePairCode = { code: value, url: `${base}/${PAIR_FRAGMENT_PREFIX}${value}`, expiresAt: expiresAt.toISOString() };
    return c.json(body, 201);
  });
}
