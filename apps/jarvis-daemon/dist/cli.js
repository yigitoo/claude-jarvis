import {
  ADMIN_HEADER,
  ADMIN_REQUEST_TIMEOUT_MS,
  ActionKindSchema,
  AdminDeviceListSchema,
  AdminStatusSchema,
  AgentIdSchema,
  AgentRegistry,
  ArtifactService,
  ArtifactStore,
  BrainStore,
  ConfigSchema,
  ConfigStore,
  DeviceStore,
  JARVIS_MCP_SERVER,
  LOOPBACK_HOST,
  PairCodeResponseSchema,
  TaskModeSchema,
  VERSION,
  adminPath,
  adminRoutes,
  builtinAdapters,
  fileMode,
  findOnPath,
  jarvisTools,
  readAdminSecret,
  readJson,
  resolveJarvisHome,
  startDaemon,
  toCallToolResult
} from "./chunk-C55WSRMA.js";

// src/cli/commands/action.ts
import { parseArgs } from "util";

// src/cli/io.ts
var processIO = {
  out: (l = "") => process.stdout.write(l + "\n"),
  err: (l) => process.stderr.write(l + "\n"),
  stdin: async () => {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    return Buffer.concat(chunks).toString("utf8");
  }
};
var UsageError = class extends Error {
  name = "UsageError";
};
function requireArg(args, index, usage) {
  const v = args[index];
  if (v === void 0 || v.startsWith("--")) throw new UsageError(usage);
  return v;
}
function table(rows) {
  const widths = rows.reduce((w, r) => r.map((cell, i) => Math.max(w[i] ?? 0, cell.length)), []);
  return rows.map((r) => r.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  ").trimEnd());
}

// src/cli/commands/action.ts
var USAGE = [
  "usage: jarvis action add <kind> <target> --name <name> [--phrase <p>]... [--confirm]",
  "         kinds: open-app <App Name> | open-url <https://...> | open-path <path in a workspace>",
  "                media <play-pause|next|previous|volume-up|volume-down|mute>",
  "                task <label> --workspace <id> --prompt <text> [--mode ask|plan|build] [--agent <id>]",
  "       jarvis action list | remove <id>"
].join("\n");
function addAction(rest, ctx) {
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      name: { type: "string" },
      phrase: { type: "string", multiple: true },
      confirm: { type: "boolean", default: false },
      workspace: { type: "string" },
      prompt: { type: "string" },
      mode: { type: "string" },
      agent: { type: "string" }
    }
  });
  const kind = ActionKindSchema.parse(requireArg(positionals, 0, USAGE));
  const target = requireArg(positionals, 1, USAGE);
  const task = kind === "task" ? {
    workspaceId: values.workspace ?? "",
    prompt: values.prompt ?? "",
    mode: TaskModeSchema.parse(values.mode ?? "ask"),
    agent: values.agent ? AgentIdSchema.parse(values.agent) : void 0
  } : void 0;
  const a = ctx.config.addAction({ name: values.name ?? target, kind, target, phrases: values.phrase ?? [], confirm: values.confirm, task });
  ctx.io.out(`Added action "${a.name}" (${a.id}, ${a.kind})`);
  return 0;
}
var actionCommand = async (args, ctx) => {
  const [sub, ...rest] = args;
  if (sub === "add") return addAction(rest, ctx);
  if (sub === "remove") {
    const a = ctx.config.removeAction(requireArg(rest, 0, USAGE));
    ctx.io.out(`Removed action ${a.id}`);
    return 0;
  }
  if (sub !== "list" && sub !== void 0) throw new UsageError(USAGE);
  const list = ctx.config.get().actions;
  if (list.length === 0) ctx.io.out('No actions. Example: jarvis action add open-app Spotify --name Spotify --phrase "open spotify"');
  else table([["ID", "KIND", "TARGET", "PHRASES"], ...list.map((a) => [a.id, a.kind, a.target, a.phrases.join(" | ")])]).forEach((l) => ctx.io.out(l));
  return 0;
};

// src/cli/commands/brain.ts
import { readFileSync } from "fs";
import { parseArgs as parseArgs2 } from "util";
var USAGE2 = "usage: jarvis brain search <query> | get <slug> | add <slug> [--title T] [--type T] [--file F] | backlinks <slug>";
var brainCommand = async (args, { io, config }) => {
  const brain = new BrainStore(config.paths.brainDir);
  const [sub, ...rest] = args;
  switch (sub) {
    case "search": {
      requireArg(rest, 0, USAGE2);
      const hits = brain.search(rest.join(" "));
      if (hits.length === 0) io.out("No matches.");
      hits.forEach((h) => io.out(`${h.slug}  -  ${h.title}
    ${h.excerpt}`));
      return 0;
    }
    case "get": {
      const page = brain.get(requireArg(rest, 0, USAGE2));
      if (!page) throw new Error("No such page");
      io.out(page.markdown);
      if (page.backlinks.length) io.out(`
Backlinks: ${page.backlinks.join(", ")}`);
      return 0;
    }
    case "add": {
      const { values, positionals } = parseArgs2({ args: rest, allowPositionals: true, options: { title: { type: "string" }, type: { type: "string" }, file: { type: "string" } } });
      const body = values.file ? readFileSync(values.file, "utf8") : await io.stdin();
      const page = brain.put(requireArg(positionals, 0, USAGE2), { title: values.title, type: values.type, body });
      io.out(`Saved ${page.slug}`);
      return 0;
    }
    case "backlinks":
      brain.backlinks(requireArg(rest, 0, USAGE2)).forEach((s) => io.out(s));
      return 0;
    default:
      throw new UsageError(USAGE2);
  }
};

// src/cli/commands/config.ts
var SETTABLE = ["name", "port", "publicUrl", "defaultAgent", "autoApproveMedium", "model", "maxTurns", "approvalTimeoutMs"];
var USAGE3 = `usage: jarvis config get [key] | set <key> <value>   (keys: ${SETTABLE.join(", ")})`;
function coerce(raw) {
  if (raw === "null") return null;
  if (raw === "true" || raw === "false") return raw === "true";
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}
var configCommand = async (args, { io, config }) => {
  const [sub, key] = args;
  if (sub === "get" || sub === void 0) {
    const cfg = config.get();
    io.out(JSON.stringify(key ? cfg[key] : cfg, null, 2));
    return 0;
  }
  if (sub !== "set") throw new UsageError(USAGE3);
  const k = requireArg(args, 1, USAGE3);
  if (!SETTABLE.includes(k)) throw new UsageError(USAGE3);
  const v = coerce(requireArg(args, 2, USAGE3));
  const next = ConfigSchema.parse({ ...config.get(), [k]: k === "publicUrl" && typeof v === "string" ? v.replace(/\/+$/, "") : v });
  config.save(next);
  io.out(`${k} = ${JSON.stringify(next[k])}`);
  return 0;
};

// src/admin/client.ts
var DaemonNotRunningError = class extends Error {
  name = "DaemonNotRunningError";
  constructor() {
    super("The Jarvis daemon is not running. Start it with `jarvis start` (or your launchd/systemd service).");
  }
};
var AdminRequestError = class extends Error {
  name = "AdminRequestError";
};
var AdminClient = class {
  constructor(paths) {
    this.paths = paths;
  }
  paths;
  info() {
    return readJson(this.paths.daemonInfo, null);
  }
  base() {
    const info = this.info();
    const secret = readAdminSecret(this.paths.adminSecret);
    if (!info || !secret) throw new DaemonNotRunningError();
    return { url: `http://${LOOPBACK_HOST}:${info.port}`, secret };
  }
  async request(method, path, schema) {
    const { url, secret } = this.base();
    let res;
    try {
      res = await fetch(url + path, { method, headers: { [ADMIN_HEADER]: secret }, signal: AbortSignal.timeout(ADMIN_REQUEST_TIMEOUT_MS) });
    } catch {
      throw new DaemonNotRunningError();
    }
    if (!res.ok) throw new AdminRequestError(`${method} ${path} -> ${res.status} ${await res.text()}`);
    if (schema === null) return null;
    return schema.parse(await res.json());
  }
  async isRunning() {
    const info = this.info();
    if (!info) return false;
    try {
      const res = await fetch(`http://${LOOPBACK_HOST}:${info.port}/v1/health`, { signal: AbortSignal.timeout(ADMIN_REQUEST_TIMEOUT_MS) });
      return res.ok;
    } catch {
      return false;
    }
  }
};

// src/cli/commands/devices.ts
var devicesCommand = async (args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  const running = await admin.isRunning();
  if (args[0] === "revoke") {
    const id = requireArg(args, 1, "usage: jarvis devices revoke <deviceId>");
    if (running) await admin.request("DELETE", adminPath(adminRoutes.revokeDevice, id), null);
    else if (!new DeviceStore(config.paths.devices).revoke(id)) throw new Error(`No active device ${id}`);
    io.out(`Revoked ${id}. Its token no longer works.`);
    return 0;
  }
  const list = running ? await admin.request("GET", adminRoutes.devices, AdminDeviceListSchema) : new DeviceStore(config.paths.devices).list(true);
  if (list.length === 0) {
    io.out("No paired devices. Run `jarvis pair`.");
    return 0;
  }
  const rows = list.map((d) => [d.id, d.name, d.createdAt.slice(0, 16), d.lastSeenAt?.slice(0, 16) ?? "never", d.revokedAt ? "revoked" : "active"]);
  table([["ID", "NAME", "PAIRED", "LAST SEEN", "STATE"], ...rows]).forEach((l) => io.out(l));
  return 0;
};

// src/cli/commands/doctor.ts
import { execFile } from "child_process";
import { existsSync } from "fs";
var MIN_NODE_MAJOR = 20;
var ICON = { ok: "[ok]  ", warn: "[warn]", fail: "[FAIL]" };
var GROUP_WORLD_BITS = 63;
function nodeCheck() {
  const major = Number(process.versions.node.split(".")[0]);
  return major >= MIN_NODE_MAJOR ? { level: "ok", label: "Node.js", detail: process.versions.node } : { level: "fail", label: "Node.js", detail: `${process.versions.node} (need >= ${MIN_NODE_MAJOR})` };
}
function permChecks(p) {
  const targets = [
    [p.home, "config dir"],
    [p.config, "config.json"],
    [p.devices, "devices.json"],
    [p.adminSecret, "admin.secret"],
    [p.audit, "audit.jsonl"]
  ];
  return targets.filter(([path]) => existsSync(path)).map(([path, label]) => {
    const mode = fileMode(path) ?? 0;
    const loose = (mode & GROUP_WORLD_BITS) !== 0;
    return { level: loose ? "fail" : "ok", label: `Permissions ${label}`, detail: loose ? `${mode.toString(8)} - run: chmod go-rwx ${path}` : mode.toString(8) };
  });
}
function tailscaleCheck() {
  const bin = findOnPath("tailscale");
  if (!bin) return Promise.resolve({ level: "warn", label: "Tailscale", detail: "not installed - needed for HTTPS phone access (https://tailscale.com/download)" });
  return new Promise(
    (resolve) => execFile(bin, ["serve", "status"], { timeout: 3e3 }, (err, stdout) => {
      const serving = !err && /proxy|http/i.test(stdout);
      resolve({ level: serving ? "ok" : "warn", label: "Tailscale", detail: serving ? stdout.trim().split("\n").slice(0, 3).join(" | ") : "installed; not serving yet - run: tailscale serve --bg 7777" });
    })
  );
}
var doctorCommand = async (_args, { io, config }) => {
  const checks = [nodeCheck()];
  const registry = new AgentRegistry(builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  for (const a of await registry.detectAll()) {
    const level = a.available ? "ok" : a.isDefault ? "fail" : "warn";
    checks.push({ level, label: `Agent ${a.name}${a.isDefault ? " (default)" : ""}`, detail: a.detail ?? "" });
  }
  checks.push(await tailscaleCheck());
  checks.push(...permChecks(config.paths));
  const cfg = config.get();
  checks.push(cfg.workspaces.length ? { level: "ok", label: "Workspaces", detail: cfg.workspaces.map((w) => `${w.id}${existsSync(w.path) ? "" : " (MISSING)"}`).join(", ") } : { level: "warn", label: "Workspaces", detail: "none - jarvis workspace add <path>" });
  const running = await new AdminClient(config.paths).isRunning();
  checks.push({ level: running ? "ok" : "warn", label: "Daemon", detail: running ? "running" : "not running - jarvis start" });
  checks.forEach((c) => io.out(`${ICON[c.level]} ${c.label}: ${c.detail}`));
  return checks.some((c) => c.level === "fail") ? 1 : 0;
};

// src/mcp/stdio.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
function daemonNotifier(admin) {
  return {
    publish(e) {
      if (e.type !== "artifact.updated") return;
      admin.request("POST", adminPath(adminRoutes.artifactChanged, e.artifact.id), null).catch(() => {
      });
    }
  };
}
function buildMcpServer(tools, ctx) {
  const server = new McpServer({ name: JARVIS_MCP_SERVER, version: VERSION });
  for (const t of tools) {
    server.registerTool(t.name, { description: t.description, inputSchema: t.shape }, async (args) => toCallToolResult(await t.run(args, ctx)));
  }
  return server;
}
async function runStdioMcp(config) {
  const p = config.paths;
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir), daemonNotifier(new AdminClient(p)));
  const tools = jarvisTools({ brain: new BrainStore(p.brainDir), artifacts });
  const server = buildMcpServer(tools, { taskId: null, workspaceId: null });
  await server.connect(new StdioServerTransport());
}

// src/cli/commands/mcp.ts
var mcpCommand = async (_args, { config }) => {
  await runStdioMcp(config);
  await new Promise((resolve) => process.stdin.once("close", resolve));
  return 0;
};

// src/cli/commands/pair.ts
import qrcode from "qrcode-terminal";
var DESKTOP_PAIR_SCHEME = "jarvis://pair/";
var desktopPairLink = (code) => `${DESKTOP_PAIR_SCHEME}${encodeURIComponent(code)}`;
var pairCommand = async (_args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  const res = await admin.request("POST", adminRoutes.pairCode, PairCodeResponseSchema);
  const qr = await new Promise((resolve) => qrcode.generate(res.url, { small: true }, resolve));
  io.out(qr);
  io.out(`Scan with your phone, or open: ${res.url}`);
  io.out(`Desktop app: ${desktopPairLink(res.code)}`);
  io.out(`Code: ${res.code}  (single use, expires ${new Date(res.expiresAt).toLocaleTimeString()})`);
  if (res.url.startsWith("http://")) {
    io.out("");
    io.out("Note: this URL is plain HTTP. For phone install + microphone, expose Jarvis with");
    io.out("  tailscale serve --bg <port>   and set it with: jarvis config set publicUrl https://<machine>.<tailnet>.ts.net");
  }
  return 0;
};

// src/cli/commands/start.ts
import { parseArgs as parseArgs3 } from "util";
var LAN_WARNING = [
  "",
  "WARNING: --lan binds Jarvis to ALL network interfaces over plain HTTP.",
  "  - Anyone on this network can reach the pairing endpoint and sniff tokens.",
  "  - Phones will NOT allow PWA install or microphone access without HTTPS.",
  "  Prefer: tailscale serve --bg 7777   (HTTPS inside your tailnet only)",
  ""
];
var startCommand = async (args, { io, config }) => {
  const { values } = parseArgs3({ args, options: { port: { type: "string" }, lan: { type: "boolean", default: false } }, strict: true });
  const port = values.port ? Number(values.port) : void 0;
  if (values.lan) LAN_WARNING.forEach((l) => io.err(l));
  const daemon = await startDaemon({ home: config.paths.home, port, lan: values.lan, log: io.out });
  const cfg = config.get();
  io.out(`Computer name: ${cfg.name}. Workspaces: ${cfg.workspaces.map((w) => w.name).join(", ") || "(none - run `jarvis workspace add <path>`)"}`);
  io.out(`Phone access: run \`tailscale serve --bg ${daemon.port}\`, then \`jarvis pair\`.`);
  await new Promise((resolve) => {
    const stop = () => {
      io.out("Stopping Jarvis...");
      void daemon.close().then(resolve);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  return 0;
};

// src/cli/commands/status.ts
var statusCommand = async (_args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  if (!await admin.isRunning()) {
    io.out("Jarvis daemon: not running (start with `jarvis start`).");
    io.out(`Config: ${config.paths.home}`);
    return 1;
  }
  const s = await admin.request("GET", adminRoutes.status, AdminStatusSchema);
  io.out(`Jarvis daemon ${s.version}: running (pid ${s.pid}) on 127.0.0.1:${s.port}`);
  io.out(`Name: ${s.name}   Public URL: ${s.publicUrl ?? "(not set; tailscale auto-detect or http://127.0.0.1)"}`);
  io.out(`Devices: ${s.devices}   Live connections: ${s.sseClients}`);
  io.out(`Tasks: ${s.tasks.running} running, ${s.tasks.queued} queued, ${s.tasks.total} total   Pending approvals: ${s.pendingApprovals}`);
  return 0;
};

// src/cli/commands/workspace.ts
import { parseArgs as parseArgs4 } from "util";
var USAGE4 = "usage: jarvis workspace add <path> [--name <name>] | list | remove <id|path>";
var workspaceCommand = async (args, { io, config }) => {
  const [sub, ...rest] = args;
  switch (sub) {
    case "add": {
      const { values, positionals } = parseArgs4({ args: rest, options: { name: { type: "string" } }, allowPositionals: true });
      const ws = config.addWorkspace(requireArg(positionals, 0, USAGE4), values.name);
      io.out(`Added workspace "${ws.name}" (${ws.id}) -> ${ws.path}`);
      return 0;
    }
    case "list":
    case void 0: {
      const list = config.get().workspaces;
      if (list.length === 0) io.out("No workspaces. Add one: jarvis workspace add <path>");
      else table([["ID", "NAME", "PATH"], ...list.map((w) => [w.id, w.name, w.path])]).forEach((l) => io.out(l));
      return 0;
    }
    case "remove": {
      const ws = config.removeWorkspace(requireArg(rest, 0, USAGE4));
      io.out(`Removed workspace ${ws.id}`);
      return 0;
    }
    default:
      throw new UsageError(USAGE4);
  }
};

// src/cli/main.ts
var COMMANDS = {
  start: startCommand,
  pair: pairCommand,
  devices: devicesCommand,
  workspace: workspaceCommand,
  action: actionCommand,
  status: statusCommand,
  doctor: doctorCommand,
  brain: brainCommand,
  mcp: mcpCommand,
  config: configCommand
};
var HELP = `jarvis ${VERSION} - drive Claude Code (and other coding agents) on this computer from your phone

  jarvis start [--port N] [--lan]      run the daemon (127.0.0.1 only unless --lan)
  jarvis pair                          show a one-time QR code to pair a phone
  jarvis devices [revoke <id>]         list or revoke paired devices
  jarvis workspace add <path> [--name] | list | remove <id>
  jarvis action add|list|remove        computer actions (open apps/URLs, media keys, stored tasks)
  jarvis brain search|get|add|backlinks
  jarvis mcp                           stdio MCP server (brain + show_artifact) for any agent
  jarvis config get|set <key> <value>
  jarvis status | doctor

Config dir: $JARVIS_HOME, ~/.jarvis or $XDG_CONFIG_HOME/jarvis`;
async function main(argv, io = processIO) {
  const [name, ...args] = argv;
  if (!name || name === "help" || name === "--help" || name === "-h") {
    io.out(HELP);
    return 0;
  }
  if (name === "--version" || name === "-v") {
    io.out(VERSION);
    return 0;
  }
  const cmd = COMMANDS[name];
  if (!cmd) {
    io.err(`Unknown command "${name}".

${HELP}`);
    return 2;
  }
  try {
    const config = new ConfigStore(resolveJarvisHome());
    config.init();
    return await cmd(args, { io, config });
  } catch (err) {
    io.err(err instanceof UsageError ? err.message : `jarvis ${name}: ${err.message}`);
    return err instanceof UsageError ? 2 : 1;
  }
}
export {
  main
};
//# sourceMappingURL=cli.js.map