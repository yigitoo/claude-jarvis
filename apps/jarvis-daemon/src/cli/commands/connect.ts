import { spawn, spawnSync } from "node:child_process";
import { connect as tcpConnect } from "node:net";
import { platform } from "node:os";
import { z } from "zod";
import { PAIR_FRAGMENT_PREFIX } from "@superskill/protocol";
import { DEFAULT_PORT } from "../../constants.js";
import { remoteCommand } from "../../remote/ssh.js";
import { UsageError, type CommandHandler } from "../io.js";

export const CONNECT_USAGE = "usage: jarvis connect <ssh-host> [--local-port N] [--no-open]";
/** Local end of the tunnel: away from this computer's own Jarvis on 7777. */
export const DEFAULT_TUNNEL_PORT = 17777;
const READY_TIMEOUT_MS = 15_000;

const PairJson = z.object({ code: z.string(), url: z.string(), expiresAt: z.string(), port: z.number().int().nullable() });

export function parseConnectArgs(args: readonly string[]): { host: string; localPort: number; open: boolean } {
  let host: string | null = null;
  let localPort = DEFAULT_TUNNEL_PORT;
  let open = true;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--local-port") localPort = Number(args[++i]);
    else if (a === "--no-open") open = false;
    else if (a.startsWith("-") || host) throw new UsageError(CONNECT_USAGE);
    else host = a;
  }
  if (!host || !Number.isInteger(localPort) || localPort < 1024 || localPort > 65535) throw new UsageError(CONNECT_USAGE);
  return { host, localPort, open };
}

/** `-L` forward of a local port to the server's loopback-only Jarvis; nothing else is exposed. */
export function tunnelArgs(host: string, localPort: number, remotePort: number): string[] {
  return ["-N", "-o", "ExitOnForwardFailure=yes", "-o", "ServerAliveInterval=30", "-L", `127.0.0.1:${localPort}:127.0.0.1:${remotePort}`, "--", host];
}

const portOpen = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const s = tcpConnect({ host: "127.0.0.1", port }, () => (s.destroy(), resolve(true)));
    s.on("error", () => resolve(false));
  });

/**
 * Use Jarvis running on your own server from this computer, over SSH only: asks the server's
 * jarvis for a one-time pairing code, opens a tunnel to its 127.0.0.1 port, and opens the app
 * through the tunnel already pairing. The server never listens on a public address.
 */
export const connectCommand: CommandHandler = async (args, { io }) => {
  const o = parseConnectArgs(args);
  io.out(`Asking ${o.host} for a pairing code…`);
  const pair = spawnSync("ssh", ["-o", "ConnectTimeout=15", "--", o.host, remoteCommand("~", ["jarvis", "pair", "--json"])], { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });
  const json = (pair.stdout ?? "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("{")).pop();
  const parsed = json ? PairJson.safeParse(JSON.parse(json)) : null;
  if (pair.status !== 0 || !parsed?.success) {
    io.err(`Couldn't get a code from ${o.host}. Is Jarvis installed and running there? (ssh ${o.host}, then: jarvis setup)`);
    return 1;
  }
  const remotePort = parsed.data.port ?? DEFAULT_PORT;
  if (await portOpen(o.localPort)) {
    io.err(`Port ${o.localPort} is already in use here. Pick another: jarvis connect ${o.host} --local-port 17778`);
    return 1;
  }
  const tunnel = spawn("ssh", tunnelArgs(o.host, o.localPort, remotePort), { stdio: "inherit" });
  const started = Date.now();
  while (!(await portOpen(o.localPort))) {
    if (tunnel.exitCode !== null || Date.now() - started > READY_TIMEOUT_MS) {
      io.err("The SSH tunnel didn't come up.");
      tunnel.kill();
      return 1;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const url = `http://127.0.0.1:${o.localPort}/${PAIR_FRAGMENT_PREFIX}${encodeURIComponent(parsed.data.code)}`;
  io.out(`Connected to Jarvis on ${o.host} through SSH.`);
  io.out(`Open: ${url}`);
  io.out(`The code works once, for 5 minutes. After pairing, http://127.0.0.1:${o.localPort} stays signed in while this runs. Ctrl-C closes the tunnel.`);
  if (o.open) spawnSync(platform() === "darwin" ? "open" : "xdg-open", [url], { stdio: "ignore" });
  const stop = (): void => void tunnel.kill("SIGTERM");
  process.once("SIGINT", stop);
  const code = await new Promise<number>((resolve) => tunnel.on("close", (c) => resolve(c ?? 0)));
  process.removeListener("SIGINT", stop);
  return code === 255 ? 1 : 0;
};
