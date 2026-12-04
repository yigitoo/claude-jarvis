import type { Hono } from "hono";
import { z } from "zod";
import { GestureBindingSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody } from "../validate.js";

const MAX_BINDINGS = GestureBindingSchema.shape.gesture.options.length;
const PutGesturesSchema = z.array(GestureBindingSchema).max(MAX_BINDINGS);

export function registerGestures(app: Hono<AppEnv>, d: HttpDeps): void {
  const get = routeOf("getGestures");
  app.on(get.method, get.path, (c) => c.json(d.gestures.get()));

  const put = routeOf("putGestures");
  app.on(put.method, put.path, async (c) => c.json(d.gestures.put(await jsonBody(c, PutGesturesSchema))));
}
