import { existsSync } from "node:fs";
import type { AgentInfo } from "@superskill/protocol";
import { AdminClient } from "../admin/client.js";
import { builtinAdapters } from "../agents/index.js";
import { AgentRegistry } from "../agents/registry.js";
import type { ConfigStore } from "../config/config.js";
import type { Paths } from "../config/paths.js";
import { DEFAULT_PORT } from "../constants.js";
import { findTailscale, runTailscale, tailscaleServeCommand } from "../tailscale.js";
import { fileMode } from "../util/fs.js";

/** Health checks shared by `jarvis doctor` and `jarvis setup`. */
export type Level = "ok" | "warn" | "fail";
export interface Check {
  level: Level;
  label: string;
  detail: string;
}

export const MIN_NODE_MAJOR = 20;
const GROUP_WORLD_BITS = 0o077;

export function nodeCheck(version: string = process.versions.node): Check {
  const major = Number(version.split(".")[0]);
  return major >= MIN_NODE_MAJOR
    ? { level: "ok", label: "Node.js", detail: version }
    : { level: "fail", label: "Node.js", detail: `${version} (need >= ${MIN_NODE_MAJOR})` };
}

export function permChecks(p: Paths): Check[] {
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

export function agentRegistry(config: ConfigStore): AgentRegistry {
  return new AgentRegistry(builtinAdapters(() => config.get()), () => config.get().defaultAgent);
}

export function agentChecks(agents: readonly AgentInfo[]): Check[] {
  return agents.map((a) => ({
    level: a.available ? "ok" : a.isDefault ? "fail" : "warn",
    label: `Agent ${a.name}${a.isDefault ? " (default)" : ""}`,
    detail: a.detail ?? "",
  }));
}

export async function tailscaleCheck(): Promise<Check> {
  const bin = findTailscale();
  if (!bin) return { level: "warn", label: "Tailscale", detail: "not installed - needed for HTTPS phone access (https://tailscale.com/download)" };
  const stdout = await runTailscale(bin, ["serve", "status"]);
  if (stdout === null || !/proxy|http/i.test(stdout)) {
    return { level: "warn", label: "Tailscale", detail: `installed; not serving yet - run: ${tailscaleServeCommand(DEFAULT_PORT)}` };
  }
  return { level: "ok", label: "Tailscale", detail: stdout.trim().split("\n").slice(0, 3).join(" | ") };
}

export function workspaceCheck(config: ConfigStore): Check {
  const ws = config.get().workspaces;
  return ws.length
    ? { level: "ok", label: "Workspaces", detail: ws.map((w) => `${w.id}${w.host ? ` (on ${w.host})` : existsSync(w.path) ? "" : " (MISSING)"}`).join(", ") }
    : { level: "warn", label: "Workspaces", detail: "none - jarvis workspace add <path>" };
}

export async function daemonCheck(config: ConfigStore): Promise<Check> {
  const running = await new AdminClient(config.paths).isRunning();
  return { level: running ? "ok" : "warn", label: "Daemon", detail: running ? "running" : "not running - jarvis start" };
}

/** Everything `jarvis doctor` reports, in order. */
export async function doctorChecks(config: ConfigStore): Promise<Check[]> {
  return [
    nodeCheck(),
    ...agentChecks(await agentRegistry(config).detectAll()),
    await tailscaleCheck(),
    ...permChecks(config.paths),
    workspaceCheck(config),
    await daemonCheck(config),
  ];
}

/** The subset `jarvis setup` shows as prerequisites (agents, Tailscale and workspaces get their own steps). */
export function prerequisiteChecks(config: ConfigStore): Check[] {
  return [nodeCheck(), ...permChecks(config.paths)];
}
