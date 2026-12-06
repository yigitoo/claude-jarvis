import { problem } from "../problem.js";
import { ProblemCode } from "../../errors.js";
import type { Hono } from "hono";
import { createSystemStats } from "../../system/stats.js";
import { createWeather } from "../../system/weather.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

/** GET /v1/system/stats and /v1/system/weather: this computer's load and the local weather, for the full-screen HUD. */
export function registerSystem(app: Hono<AppEnv>, d: HttpDeps): void {
  const stats = createSystemStats();
  const { method, path } = routeOf("systemStats");
  app.on(method, path, async (c) => c.json(await stats.read()));

  // GET /v1/system/weather: the HUD's weather; 503 when Open-Meteo can't be reached.
  const weather = createWeather(fetch, Date.now, () => {
    const w = d.config.get().weather;
    return { name: w.place, latitude: w.latitude, longitude: w.longitude };
  });
  const w = routeOf("weather");
  app.on(w.method, w.path, async (c) => {
    try {
      return c.json(await weather.read());
    } catch (e) {
      return problem(c, 503, ProblemCode.weatherUnavailable, "Weather unavailable", e instanceof Error ? e.message : String(e));
    }
  });
}
