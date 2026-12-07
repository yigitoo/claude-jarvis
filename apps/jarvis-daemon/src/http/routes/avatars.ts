import type { Hono } from "hono";
import { IdSchema, PutAvatarRequestSchema, PutUserPrefsRequestSchema, UpdateMeRequestSchema, type Me } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Profile pictures (yours to set or clear, everyone's to see) and your preferences. */
export function registerAvatars(app: Hono<AppEnv>, d: HttpDeps): void {
  const meBody = (userId: string): Me => {
    const user = d.users.get(userId);
    if (!user) throw notFound("User");
    return { user, users: d.users.list() };
  };

  const put = routeOf("putAvatar");
  app.on(put.method, put.path, async (c) => {
    const userId = c.get("device").userId;
    const body = await jsonBody(c, PutAvatarRequestSchema);
    d.users.setAvatar(userId, Buffer.from(body.data, "base64"));
    // Everyone's account rows and the Hub show the new face.
    d.changed(null, "devices", null);
    return c.json(meBody(userId));
  });

  const del = routeOf("deleteAvatar");
  app.on(del.method, del.path, (c) => {
    const userId = c.get("device").userId;
    d.users.removeAvatar(userId);
    d.changed(null, "devices", null);
    return c.json(meBody(userId));
  });

  const get = routeOf("userAvatar");
  app.on(get.method, get.path, (c) => {
    const pic = d.users.avatar(param(c, "id", IdSchema));
    if (!pic) throw notFound("Picture");
    return new Response(new Uint8Array(pic.bytes), {
      headers: { "Content-Type": pic.type, "Content-Length": String(pic.bytes.length), "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
    });
  });

  const update = routeOf("updateMe");
  app.on(update.method, update.path, async (c) => {
    const userId = c.get("device").userId;
    const body = await jsonBody(c, UpdateMeRequestSchema);
    d.users.rename(userId, body.name);
    // Everyone's lists show the new name.
    d.changed(null, "devices", null);
    return c.json(meBody(userId));
  });

  // Preferences: the same theme and chat text on every device of yours.
  const getPrefs = routeOf("getPrefs");
  app.on(getPrefs.method, getPrefs.path, (c) => c.json(d.users.prefs(c.get("device").userId)));

  const putPrefs = routeOf("putPrefs");
  app.on(putPrefs.method, putPrefs.path, async (c) => {
    const userId = c.get("device").userId;
    const body = await jsonBody(c, PutUserPrefsRequestSchema);
    const saved = d.users.setPrefs(userId, body.prefs);
    d.changed(userId, "devices", null);
    return c.json(saved);
  });
}
