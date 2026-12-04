import type { Hono } from "hono";
import { GestureBindingsSchema, GestureSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody } from "../validate.js";

/** At most one binding per gesture. */
const PutGesturesSchema = GestureBindingsSchema.max(GestureSchema.options.length);

export function registerGestures(app: Hono<AppEnv>, d: HttpDeps): void {
  const get = routeOf("getGestures");
  app.on(get.method, get.path, (c) => c.json(d.gestures.get()));

  const put = routeOf("putGestures");
  app.on(put.method, put.path, async (c) => c.json(d.gestures.put(await jsonBody(c, PutGesturesSchema))));
}
