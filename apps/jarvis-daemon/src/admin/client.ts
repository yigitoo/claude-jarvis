import type { z, ZodTypeAny } from "zod";
import type { Paths } from "../config/paths.js";
import { ADMIN_REQUEST_TIMEOUT_MS } from "../constants.js";
import type { DaemonInfo } from "../daemon/server.js";
import { routeOf } from "../http/route-table.js";
import { readJson } from "../util/fs.js";
import { loopbackUrl } from "../util/url.js";
import { ADMIN_HEADER } from "./contract.js";
import { readAdminSecret } from "./secret.js";

export class DaemonNotRunningError extends Error {
  override name = "DaemonNotRunningError";
  constructor() {
    super("The Jarvis daemon is not running. Start it with `jarvis start` (or your launchd/systemd service).");
  }
}

export class AdminRequestError extends Error {
  override name = "AdminRequestError";
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** A failed reply in words: the problem's detail or title ("Approval not found"), else the raw text. */
export async function adminFailure(method: string, path: string, res: Response): Promise<AdminRequestError> {
  const text = await res.text();
  let said = "";
  try {
    const p = JSON.parse(text) as { title?: unknown; detail?: unknown };
    said = typeof p.detail === "string" && p.detail ? p.detail : typeof p.title === "string" ? p.title : "";
  } catch {
    // not a problem+json body
  }
  return new AdminRequestError(said || `${method} ${path} -> ${res.status} ${text.slice(0, 300)}`, res.status);
}

const HEALTH_PATH = routeOf("health").path;

export interface AdminRequestInit {
  body?: Uint8Array;
  contentType?: string;
  timeoutMs?: number;
}

/** CLI -> daemon over loopback with the local admin secret. */
export class AdminClient {
  constructor(private readonly paths: Paths) {}

  info(): DaemonInfo | null {
    return readJson<DaemonInfo | null>(this.paths.daemonInfo, null);
  }

  private base(): { url: string; secret: string } {
    const info = this.info();
    const secret = readAdminSecret(this.paths.adminSecret);
    if (!info || !secret) throw new DaemonNotRunningError();
    return { url: loopbackUrl(info.port), secret };
  }

  async request<S extends ZodTypeAny | null>(method: string, path: string, schema: S, init: AdminRequestInit = {}): Promise<S extends ZodTypeAny ? z.infer<S> : null> {
    const { url, secret } = this.base();
    const headers: Record<string, string> = { [ADMIN_HEADER]: secret, ...(init.contentType ? { "Content-Type": init.contentType } : {}) };
    const signal = AbortSignal.timeout(init.timeoutMs ?? ADMIN_REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url + path, { method, headers, body: init.body, signal });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") throw new AdminRequestError(`${method} ${path} timed out`);
      throw new DaemonNotRunningError();
    }
    if (!res.ok) throw await adminFailure(method, path, res);
    if (schema === null) return null as S extends ZodTypeAny ? z.infer<S> : null;
    return schema.parse(await res.json()) as S extends ZodTypeAny ? z.infer<S> : null;
  }

  /** POST JSON, read raw bytes back (WAV from the text-to-speech route). */
  async requestBytes(method: string, path: string, json: unknown, timeoutMs = ADMIN_REQUEST_TIMEOUT_MS): Promise<Uint8Array> {
    const { url, secret } = this.base();
    let res: Response;
    try {
      res = await fetch(url + path, { method, headers: { [ADMIN_HEADER]: secret, "Content-Type": "application/json" }, body: JSON.stringify(json), signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") throw new AdminRequestError(`${method} ${path} timed out`);
      throw new DaemonNotRunningError();
    }
    if (!res.ok) throw await adminFailure(method, path, res);
    return new Uint8Array(await res.arrayBuffer());
  }

  async isRunning(): Promise<boolean> {
    const info = this.info();
    if (!info) return false;
    try {
      const res = await fetch(`${loopbackUrl(info.port)}${HEALTH_PATH}`, { signal: AbortSignal.timeout(ADMIN_REQUEST_TIMEOUT_MS) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
