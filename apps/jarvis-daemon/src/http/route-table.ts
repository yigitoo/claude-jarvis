import { actionManageRoutes, brainManageRoutes, skillRoutes, speechSettingsRoutes, environmentRoutes, emailRoutes, computerRoutes, fileRoutes, routes, workspaceRoutes, scheduleRoutes, taskManageRoutes, speechRoutes, ttsRoutes, systemRoutes, issueRoutes, hubRoutes, logRoutes, avatarRoutes, prefsRoutes, profileRoutes, databaseRoutes, vaultRoutes, libraryRoutes } from "@superskill/protocol";

/** Every protocol route: the frozen v1 table plus additive tables (speech, text-to-speech). */
const ALL_ROUTES = { ...routes, ...speechRoutes, ...ttsRoutes, ...scheduleRoutes, ...taskManageRoutes, ...computerRoutes, ...workspaceRoutes, ...actionManageRoutes, ...brainManageRoutes, ...speechSettingsRoutes, ...environmentRoutes, ...emailRoutes, ...skillRoutes, ...systemRoutes, ...fileRoutes, ...issueRoutes, ...hubRoutes, ...logRoutes, ...avatarRoutes, ...prefsRoutes, ...profileRoutes, ...databaseRoutes, ...vaultRoutes, ...libraryRoutes } as const;

export type RouteKey = keyof typeof ALL_ROUTES;
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Params whose values may contain "/" (brain slugs) need Hono's regex form. */
const MULTI_SEGMENT_PARAMS: Record<string, string> = { ":slug": ":slug{.+}" };

/** Method + Hono path for a protocol route (the protocol route table is the single source). */
export function routeOf(key: RouteKey): { method: HttpMethod; path: string } {
  const [method, path] = ALL_ROUTES[key].split(" ") as [HttpMethod, string];
  const honoPath = Object.entries(MULTI_SEGMENT_PARAMS).reduce((p, [from, to]) => p.replace(from, to), path);
  return { method, path: honoPath };
}
