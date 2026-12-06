import type { Hono } from "hono";
import { PairRequestSchema, type PairResponse } from "@superskill/protocol";
import { ProblemCode } from "../../errors.js";
import { clientIp } from "../client-ip.js";
import type { HttpDeps } from "../deps.js";
import { problem } from "../problem.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody } from "../validate.js";

export function registerPair(app: Hono<AppEnv>, d: HttpDeps): void {
  const { method, path } = routeOf("pair");
  app.on(method, path, async (c) => {
    const ip = clientIp(c);
    c.set("ip", ip);
    if (!d.pairLimiter.hit(ip)) {
      return problem(c, 429, ProblemCode.rateLimited, "Too many pairing attempts", "Try again in a minute.", { "Retry-After": String(d.pairLimiter.retryAfterSeconds(ip)) });
    }
    const body = await jsonBody(c, PairRequestSchema);
    const userId = d.pairing.consume(body.code);
    if (!userId) {
      return problem(c, 401, ProblemCode.invalidPairCode, "Invalid or expired pairing code", "Run `jarvis pair` on the computer for a fresh code.");
    }
    const { device, token } = d.devices.create(body.deviceName, userId);
    d.audit.write({ event: "device.paired", deviceId: device.id, userId, ip, taskId: null });
    const user = d.users.get(userId);
    const res: PairResponse = { deviceId: device.id, token, computerName: d.config.get().name, ...(user ? { user } : {}) };
    return c.json(res, 201);
  });
}
