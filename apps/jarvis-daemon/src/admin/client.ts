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
}

const HEALTH_PATH = routeOf("health").path;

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

  async request<S extends ZodTypeAny | null>(method: string, path: string, schema: S): Promise<S extends ZodTypeAny ? z.infer<S> : null> {
    const { url, secret } = this.base();
    let res: Response;
    try {
      res = await fetch(url + path, { method, headers: { [ADMIN_HEADER]: secret }, signal: AbortSignal.timeout(ADMIN_REQUEST_TIMEOUT_MS) });
    } catch {
      throw new DaemonNotRunningError();
    }
    if (!res.ok) throw new AdminRequestError(`${method} ${path} -> ${res.status} ${await res.text()}`);
    if (schema === null) return null as S extends ZodTypeAny ? z.infer<S> : null;
    return schema.parse(await res.json()) as S extends ZodTypeAny ? z.infer<S> : null;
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
