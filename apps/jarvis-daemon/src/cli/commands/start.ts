import { parseArgs } from "node:util";
import { startDaemon } from "../../daemon/server.js";
import { DEFAULT_PORT } from "../../constants.js";
import { tailscaleServeCommand } from "../../tailscale.js";
import type { CommandHandler } from "../io.js";
import { shouldStamp, stampConsole } from "../../util/log-time.js";

const LAN_WARNING = [
  "",
  "WARNING: --lan binds Jarvis to ALL network interfaces over plain HTTP.",
  "  - Anyone on this network can reach the pairing endpoint and sniff tokens.",
  "  - Phones will NOT allow PWA install or microphone access without HTTPS.",
  `  Prefer: ${tailscaleServeCommand(DEFAULT_PORT)}   (HTTPS inside your tailnet only)`,
  "",
];

export const startCommand: CommandHandler = async (args, ctx) => {
  const { config } = ctx;
  // Under launchd stdout is the log file: give every line a time (journald adds its own).
  const io = !shouldStamp({ isTTY: process.stdout.isTTY, env: process.env }) ? ctx.io : { ...ctx.io, ...stampConsole({ out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) };
  const { values } = parseArgs({ args, options: { port: { type: "string" }, lan: { type: "boolean", default: false } }, strict: true });
  const port = values.port ? Number(values.port) : undefined;
  if (values.lan) LAN_WARNING.forEach((l) => io.err(l));
  const daemon = await startDaemon({ home: config.paths.home, port, lan: values.lan, log: io.out });
  const cfg = config.get();
  io.out(`Computer name: ${cfg.name}. Workspaces: ${cfg.workspaces.map((w) => w.name).join(", ") || "(none - run `jarvis workspace add <path>`)"}`);
  io.out(`Phone access: run \`${tailscaleServeCommand(daemon.port)}\`, then \`jarvis pair\`.`);
  await new Promise<void>((resolve) => {
    const stop = (): void => {
      io.out("Stopping Jarvis...");
      void daemon.close().then(resolve);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  return 0;
};
