import { claimPort, isJarvisAt } from "./standby.js";
import { rmSync } from "node:fs";
import { serve, type ServerType } from "@hono/node-server";
import { rotateAdminSecret } from "../admin/secret.js";
import { ConfigStore } from "../config/config.js";
import { pathsFor } from "../config/paths.js";
import { LOOPBACK_HOST } from "../constants.js";
import { createApp } from "../http/app.js";
import { detectTailscaleUrl } from "../tailscale.js";
import { nowIso } from "../util/clock.js";
import { writeJson } from "../util/fs.js";
import { loopbackUrl } from "../util/url.js";
import { createContainer, type ContainerOptions } from "./container.js";

export const LAN_HOST = "0.0.0.0";

export interface StartOptions extends Omit<ContainerOptions, "adminSecret"> {
  port?: number;
  lan?: boolean;
  log?: (line: string) => void;
  /** While another Jarvis holds the port, try again this often (tests use a short one). */
  standbyRetryMs?: number;
}

export interface RunningDaemon {
  port: number;
  host: string;
  url: string;
  close(): Promise<void>;
}

/** Info file the CLI reads to find the running daemon. */
export interface DaemonInfo {
  pid: number;
  host: string;
  port: number;
  startedAt: string;
}

type FetchHandler = Parameters<typeof serve>[0]["fetch"];

function listen(fetch: FetchHandler, host: string, port: number): Promise<{ server: ServerType; port: number }> {
  return new Promise((resolve, reject) => {
    const server = serve({ fetch, hostname: host, port }, (info) => resolve({ server, port: info.port }));
    server.once("error", reject);
  });
}

/** How often a standing-by daemon tries the port again. */
const STANDBY_RETRY_MS = 5000;

const NOT_READY = (): Response => new Response("Jarvis is starting", { status: 503, headers: { "retry-after": "1" } });

/**
 * Start the daemon: claim the port first, then rotate the admin secret and build the container.
 * Binding first means a second `jarvis start` stands by (or fails, if the port is not Jarvis) before it can recover or
 * start tasks, or rotate the secret, under a daemon that is still running.
 */
let guarded = false;
/**
 * A stray rejection or throw in a timer (a full disk, a bad file) is logged instead of killing the
 * daemon: the phone and the HUD depend on it staying up, and launchd restarts are slow and lose
 * running tasks.
 */
function guardProcess(): void {
  if (guarded) return;
  guarded = true;
  process.on("unhandledRejection", (reason) => {
    console.error(`jarvis: unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`);
  });
  process.on("uncaughtException", (err) => {
    console.error(`jarvis: uncaught exception: ${err.stack ?? err.message}`);
    // Without its port the daemon is useless: exit so launchd tries again.
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EADDRINUSE" || code === "EACCES") process.exit(1);
  });
}

export async function startDaemon(o: StartOptions): Promise<RunningDaemon> {
  guardProcess();
  const log = o.log ?? ((l: string) => console.log(l));
  const host = o.lan ? LAN_HOST : LOOPBACK_HOST;
  // The real app is swapped in once the container exists; forward every argument (Hono's node
  // server passes the incoming socket as env, which the admin loopback check reads).
  let handle: FetchHandler = NOT_READY;
  const port = o.port ?? new ConfigStore(o.home).get().port;
  const { server, port: bound } = await claimPort(() => listen((req, ...rest) => handle(req, ...rest), host, port), {
    isOtherJarvis: () => isJarvisAt(port),
    log,
    retryMs: o.standbyRetryMs ?? STANDBY_RETRY_MS,
  });
  let container: ReturnType<typeof createContainer>;
  try {
    container = createContainer({ ...o, adminSecret: rotateAdminSecret(pathsFor(o.home).adminSecret) });
  } catch (err) {
    await new Promise<void>((r) => server.close(() => r()));
    throw err;
  }
  let tailscaleUrl: string | null = null;
  void detectTailscaleUrl().then((u) => (tailscaleUrl = u));
  const app = createApp(container.deps, {
    port: () => bound,
    publicUrl: () => container.config.get().publicUrl ?? tailscaleUrl ?? loopbackUrl(bound),
  });
  handle = app.fetch;
  const info: DaemonInfo = { pid: process.pid, host, port: bound, startedAt: nowIso() };
  writeJson(container.config.paths.daemonInfo, info);
  log(`Jarvis daemon listening on http://${host === LAN_HOST ? "<all interfaces>" : host}:${bound}`);
  return {
    port: bound,
    host,
    url: loopbackUrl(bound),
    async close() {
      await container.shutdown();
      await new Promise<void>((r) => {
        server.close(() => r());
        if ("closeAllConnections" in server) server.closeAllConnections();
      });
      rmSync(container.config.paths.daemonInfo, { force: true });
    },
  };
}
