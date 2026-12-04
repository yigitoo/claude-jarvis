import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { AdminClient } from "../../admin/client.js";
import { builtinAdapters } from "../../agents/index.js";
import { AgentRegistry } from "../../agents/registry.js";
import type { Paths } from "../../config/paths.js";
import { fileMode } from "../../util/fs.js";
import { findOnPath } from "../../util/which.js";
import type { CommandHandler } from "../io.js";

type Level = "ok" | "warn" | "fail";
interface Check {
  level: Level;
  label: string;
  detail: string;
}

const MIN_NODE_MAJOR = 20;
const ICON: Record<Level, string> = { ok: "[ok]  ", warn: "[warn]", fail: "[FAIL]" };
const GROUP_WORLD_BITS = 0o077;

function nodeCheck(): Check {
  const major = Number(process.versions.node.split(".")[0]);
  return major >= MIN_NODE_MAJOR
    ? { level: "ok", label: "Node.js", detail: process.versions.node }
    : { level: "fail", label: "Node.js", detail: `${process.versions.node} (need >= ${MIN_NODE_MAJOR})` };
}

function permChecks(p: Paths): Check[] {
  const targets: Array<[string, string]> = [
    [p.home, "config dir"],
    [p.config, "config.json"],
    [p.devices, "devices.json"],
    [p.adminSecret, "admin.secret"],
    [p.audit, "audit.jsonl"],
  ];
  return targets
    .filter(([path]) => existsSync(path))
    .map(([path, label]) => {
      const mode = fileMode(path) ?? 0;
      const loose = (mode & GROUP_WORLD_BITS) !== 0;
      return { level: loose ? "fail" : "ok", label: `Permissions ${label}`, detail: loose ? `${mode.toString(8)} - run: chmod go-rwx ${path}` : mode.toString(8) };
    });
}

function tailscaleCheck(): Promise<Check> {
  const bin = findOnPath("tailscale");
  if (!bin) return Promise.resolve({ level: "warn", label: "Tailscale", detail: "not installed - needed for HTTPS phone access (https://tailscale.com/download)" });
  return new Promise((resolve) =>
    execFile(bin, ["serve", "status"], { timeout: 3000 }, (err, stdout) => {
      const serving = !err && /proxy|http/i.test(stdout);
      resolve({ level: serving ? "ok" : "warn", label: "Tailscale", detail: serving ? stdout.trim().split("\n").slice(0, 3).join(" | ") : "installed; not serving yet - run: tailscale serve --bg 7777" });
    }),
  );
}

export const doctorCommand: CommandHandler = async (_args, { io, config }) => {
  const checks: Check[] = [nodeCheck()];
  const registry = new AgentRegistry(builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  for (const a of await registry.detectAll()) {
    const level: Level = a.available ? "ok" : a.isDefault ? "fail" : "warn";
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
