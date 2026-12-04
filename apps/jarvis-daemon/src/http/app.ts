import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { API_PREFIX } from "@superskill/protocol";
import { BODY_LIMIT_DEFAULT_BYTES } from "../constants.js";
import { ProblemCode } from "../errors.js";
import type { HttpDeps } from "./deps.js";
import { auditTrail } from "./middleware/audit.js";
import { requireDevice } from "./middleware/auth.js";
import { sameOrigin } from "./middleware/same-origin.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { errorToProblem, problem } from "./problem.js";
import { routeOf } from "./route-table.js";
import { registerActions } from "./routes/actions.js";
import { registerAdmin, type AdminInfo } from "./routes/admin.js";
import { registerApprovals } from "./routes/approvals.js";
import { registerArtifacts } from "./routes/artifacts.js";
import { registerBrain } from "./routes/brain.js";
import { registerDevices } from "./routes/devices.js";
import { registerEvents } from "./routes/events.js";
import { registerGestures } from "./routes/gestures.js";
import { registerHealth } from "./routes/health.js";
import { registerPair } from "./routes/pair.js";
import { registerTasks } from "./routes/tasks.js";
import { registerWorkspaces } from "./routes/workspaces.js";
import { registerStatic } from "./static.js";
import type { AppEnv } from "./types.js";

const PUBLIC_PATHS = new Set([routeOf("health").path, routeOf("pair").path]);
const CREATE_TASK_PATH = routeOf("createTask").path;
const API_ROUTES = `${API_PREFIX}/*`;

/** Builds the Hono app: middleware chain, protocol routes, admin API, PWA. */
export function createApp(d: HttpDeps, admin: AdminInfo): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.onError(errorToProblem);
  app.notFound((c) => problem(c, 404, ProblemCode.notFound, "Not found"));
  app.use("*", securityHeaders);
  app.use(API_ROUTES, sameOrigin(() => [d.config.get().publicUrl].filter((x): x is string => Boolean(x)).map((u) => new URL(u).origin)));
  app.use(API_ROUTES, async (c, next) => {
    // Task creation carries images and has its own larger limit.
    if (c.req.path === CREATE_TASK_PATH && c.req.method === "POST") return next();
    return bodyLimit({ maxSize: BODY_LIMIT_DEFAULT_BYTES, onError: (cc) => problem(cc, 413, ProblemCode.payloadTooLarge, "Request too large") })(c, next);
  });
  app.use(API_ROUTES, auditTrail(d.audit));
  const auth = requireDevice(d.devices, d.authFailureLimiter);
  app.use(API_ROUTES, async (c, next) => (PUBLIC_PATHS.has(c.req.path) ? next() : auth(c, next)));

  for (const register of [registerHealth, registerPair, registerDevices, registerWorkspaces, registerTasks, registerApprovals, registerEvents, registerBrain, registerActions, registerGestures, registerArtifacts]) {
    register(app, d);
  }
  registerAdmin(app, d, admin);
  registerStatic(app, d.appDir);
  return app;
}
