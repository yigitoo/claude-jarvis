import type { z } from "zod";
import { actionManageRoutes, brainManageRoutes, skillRoutes, speechSettingsRoutes, environmentRoutes, emailRoutes, computerRoutes, fileRoutes, routes, workspaceRoutes, scheduleRoutes, taskManageRoutes, speechRoutes, ttsRoutes, systemRoutes, issueRoutes, hubRoutes, logRoutes, avatarRoutes, prefsRoutes, profileRoutes, libraryRoutes, databaseRoutes, vaultRoutes } from "@superskill/protocol";
import { ApiError, errorFromResponse, HTTP_UNAUTHORIZED, isAbort, networkError } from "./errors";

/** The protocol's routes plus its separate speech tables (speech-to-text and text-to-speech). */
const ROUTES = { ...routes, ...speechRoutes, ...ttsRoutes, ...scheduleRoutes, ...taskManageRoutes, ...computerRoutes, ...workspaceRoutes, ...actionManageRoutes, ...brainManageRoutes, ...speechSettingsRoutes, ...environmentRoutes, ...emailRoutes, ...skillRoutes, ...systemRoutes, ...fileRoutes, ...issueRoutes, ...hubRoutes, ...logRoutes, ...avatarRoutes, ...prefsRoutes, ...profileRoutes, ...libraryRoutes, ...databaseRoutes, ...vaultRoutes } as const;
export type RouteName = keyof typeof ROUTES;
export type Query = Record<string, string | number | boolean | undefined>;

export interface HttpOptions {
  /** Origin of the daemon. "" = same origin (the daemon serves this app). */
  baseUrl?: string;
  getToken?: () => string | null;
  fetch?: typeof fetch;
  /**
   * Called on any 401 with the token the request carried (null: it carried none), so the app can
   * drop that credential and return to pairing.
   */
  onUnauthorized?: (rejectedToken: string | null) => void;
}

export interface RequestInit {
  params?: Record<string, string>;
  query?: Query;
  /** JSON body. */
  body?: unknown;
  /** Binary body sent as is (a WAV recording), with its media type. */
  raw?: { data: Blob | Uint8Array<ArrayBuffer>; type: string };
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Turns a protocol route ("GET /v1/tasks/:id") + params into a method and URL. */
export function resolveRoute(name: RouteName, params: Record<string, string> = {}, query: Query = {}) {
  const [method = "GET", template = ""] = ROUTES[name].split(" ");
  const path = template.replace(/:(\w+)/g, (_m, key: string) => {
    const value = params[key];
    if (value === undefined) throw new Error(`Missing route param ${key} for ${name}`);
    return encodeURIComponent(value);
  });
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "") search.set(k, String(v));
  const qs = search.toString();
  return { method, path: qs ? `${path}?${qs}` : path };
}

/** Routes that work without a device token. */
const PUBLIC_ROUTES: ReadonlySet<RouteName> = new Set(["health", "pair"]);

export function createHttp(opts: HttpOptions = {}) {
  const base = (opts.baseUrl ?? "").replace(/\/$/, "");
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  function headersFor(init: RequestInit, token: string | null): Headers {
    const h = new Headers({ Accept: "application/json", ...init.headers });
    if (init.raw) h.set("Content-Type", init.raw.type);
    else if (init.body !== undefined) h.set("Content-Type", "application/json");
    if (token) h.set("Authorization", `Bearer ${token}`);
    return h;
  }

  /** Raw request: resolves for any HTTP status, rejects only on network failure. */
  async function send(name: RouteName, init: RequestInit = {}): Promise<Response> {
    const { method, path } = resolveRoute(name, init.params, init.query);
    // Health is public but answers a paired device in full (agents, memory), so it gets the token.
    const token = name === "pair" ? null : opts.getToken?.() || null;
    try {
      const res = await doFetch(`${base}${path}`, {
        method,
        headers: headersFor(init, token),
        body: init.raw ? init.raw.data : init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: init.signal,
        cache: "no-store",
      });
      if (res.status === HTTP_UNAUTHORIZED && !PUBLIC_ROUTES.has(name)) opts.onUnauthorized?.(token);
      return res;
    } catch (e) {
      if (isAbort(e)) throw e;
      throw networkError();
    }
  }

  async function ok(name: RouteName, init: RequestInit = {}): Promise<Response> {
    const res = await send(name, init);
    if (!res.ok) throw await errorFromResponse(res);
    return res;
  }

  /** Request + zod validation of the JSON body. */
  async function json<S extends z.ZodTypeAny>(schema: S, name: RouteName, init: RequestInit = {}): Promise<z.infer<S>> {
    const res = await ok(name, init);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new ApiError("invalid_response", "The computer sent a response this app can't read.", res.status);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new ApiError("invalid_response", `Unexpected response from ${ROUTES[name]}: ${issue?.path.join(".")} ${issue?.message ?? ""}`.trim(), res.status);
    }
    return parsed.data;
  }

  async function empty(name: RouteName, init: RequestInit = {}): Promise<void> {
    await ok(name, init);
  }

  async function text(name: RouteName, init: RequestInit = {}): Promise<string> {
    const res = await ok(name, init);
    return res.text();
  }

  /** Binary response body (a synthesized WAV). */
  async function bytes(name: RouteName, init: RequestInit = {}): Promise<ArrayBuffer> {
    const res = await ok(name, init);
    return res.arrayBuffer();
  }

  return { send, json, empty, text, bytes };
}

