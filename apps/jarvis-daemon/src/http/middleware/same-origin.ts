import type { MiddlewareHandler } from "hono";
import { ProblemCode } from "../../errors.js";
import { problem } from "../problem.js";
import type { AppEnv } from "../types.js";

/**
 * CORS policy = same-origin only: no Access-Control-* headers are ever sent, and
 * any API request carrying a foreign Origin is refused (defense in depth; bearer
 * tokens are not ambient credentials anyway).
 */
export function sameOrigin(allowedOrigins: () => readonly string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (!origin) return next();
    const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
    const own = host ? [`http://${host}`, `https://${host}`] : [];
    if ([...own, ...allowedOrigins()].includes(origin)) return next();
    return problem(c, 403, ProblemCode.forbidden, "Cross-origin request refused", `Origin ${origin} is not allowed`);
  };
}
