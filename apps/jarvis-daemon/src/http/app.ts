import { Hono } from "hono";
import { API_PREFIX, LIBRARY_FILE_MAX_BYTES } from "@superskill/protocol";
import { BODY_LIMIT_DEFAULT_BYTES } from "../constants.js";
import { ProblemCode } from "../errors.js";
import { limitBody } from "./body-limit.js";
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
import { registerHub } from "./routes/hub.js";
import { registerDatabases } from "./routes/databases.js";
import { registerLibrary } from "./routes/library.js";
import { registerLogs } from "./routes/logs.js";
import { registerAvatars } from "./routes/avatars.js";
import { registerDevices } from "./routes/devices.js";
import { registerEvents } from "./routes/events.js";
import { registerGestures } from "./routes/gestures.js";
import { registerSchedules } from "./routes/schedules.js";
import { registerHealth } from "./routes/health.js";
import { registerPair } from "./routes/pair.js";
import { registerSpeech } from "./routes/speech.js";
import { registerTasks } from "./routes/tasks.js";
import { registerWorkspaces } from "./routes/workspaces.js";
import { registerEnvironments } from "./routes/environments.js";
import { registerEmail } from "./routes/email.js";
import { registerSkills } from "./routes/skills.js";
import { registerSystem } from "./routes/system.js";
import { registerFiles } from "./routes/files.js";
import { registerIssues } from "./routes/issues.js";
import { registerStatic } from "./static.js";
import type { AppEnv } from "./types.js";

const PUBLIC_PATHS = new Set([routeOf("health").path, routeOf("pair").path]);
/** POST routes that carry large bodies and set their own limit (images, audio). */
const PROJECT_FILE_PATH = /^\/v1\/workspaces\/[^/]+\/files$/;
/** Saving a file from the code screen: 1 MB of text is at most ~6 MB of JSON-escaped string. */
const EDITOR_FILE_PATH = /^\/v1\/workspaces\/[^/]+\/file$/;
const OWN_BODY_LIMIT = new Set([routeOf("createTask").path, routeOf("transcribe").path]);
const API_ROUTES = `${API_PREFIX}/*`;

/** Builds the Hono app: middleware chain, protocol routes, admin API, PWA. */
export function createApp(d: HttpDeps, admin: AdminInfo): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.onError(errorToProblem);
  app.notFound((c) => problem(c, 404, ProblemCode.notFound, "Not found"));
  app.use("*", securityHeaders);
  app.use(API_ROUTES, sameOrigin(() => [d.config.get().publicUrl].filter((x): x is string => Boolean(x)).map((u) => new URL(u).origin)));
  const defaultLimit = limitBody(BODY_LIMIT_DEFAULT_BYTES);
  // Project context files: 2 MB decoded is about 2.7 MB of base64 JSON.
  const fileLimit = limitBody(3 * 1024 * 1024);
  const editorLimit = limitBody(6 * 1024 * 1024 + 4096);
  // A Library upload: the file and a thumbnail as base64 JSON.
  const libraryPath = routeOf("uploadLibraryFile").path;
  const libraryLimit = limitBody(Math.ceil((LIBRARY_FILE_MAX_BYTES * 4) / 3) + 512 * 1024);
  app.use(API_ROUTES, async (c, next) => {
    if (c.req.method === "PUT" && EDITOR_FILE_PATH.test(c.req.path)) return editorLimit(c, next);
    if (c.req.method === "POST" && OWN_BODY_LIMIT.has(c.req.path)) return next();
    if (c.req.method === "POST" && c.req.path === libraryPath) return libraryLimit(c, next);
    if (c.req.method === "POST" && PROJECT_FILE_PATH.test(c.req.path)) return fileLimit(c, next);
    return defaultLimit(c, next);
  });
  app.use(API_ROUTES, auditTrail(d.audit));
  const auth = requireDevice(d.devices, d.authFailureLimiter);
  app.use(API_ROUTES, async (c, next) => (PUBLIC_PATHS.has(c.req.path) ? next() : auth(c, next)));

  for (const register of [registerHealth, registerPair, registerDevices, registerWorkspaces, registerEnvironments, registerEmail, registerTasks, registerApprovals, registerEvents, registerBrain, registerActions, registerGestures, registerArtifacts, registerSpeech, registerSchedules, registerSkills, registerSystem, registerFiles, registerIssues, registerHub, registerLibrary, registerLogs, registerAvatars, registerDatabases]) {
    register(app, d);
  }
  registerAdmin(app, d, admin);
  registerStatic(app, d.appDir);
  return app;
}
