import { execFile } from "node:child_process";
import { findOnPath } from "./util/which.js";

const TAILSCALE_BIN = "tailscale";
const TAILSCALE_TIMEOUT_MS = 3000;

interface TailscaleStatus {
  Self?: { DNSName?: string; Online?: boolean };
  BackendState?: string;
}

/** The command that exposes the daemon over HTTPS inside the tailnet (shown in hints). */
export const tailscaleServeCommand = (port: number): string => `tailscale serve --bg ${port}`;

/** Path of the `tailscale` CLI, or null when it is not installed. */
export const findTailscale = (): string | null => findOnPath(TAILSCALE_BIN);

/** Runs `tailscale <args>` with a timeout; resolves stdout, or null on any failure. */
export function runTailscale(bin: string, args: readonly string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(bin, [...args], { timeout: TAILSCALE_TIMEOUT_MS }, (err, stdout) => resolve(err ? null : stdout));
  });
}

/** `https://<machine>.<tailnet>.ts.net` from `tailscale status --json`, or null. */
export async function detectTailscaleUrl(): Promise<string | null> {
  const bin = findTailscale();
  if (!bin) return null;
  const stdout = await runTailscale(bin, ["status", "--json"]);
  if (stdout === null) return null;
  try {
    const s = JSON.parse(stdout) as TailscaleStatus;
    const dns = s.Self?.DNSName?.replace(/\.$/, "");
    return s.BackendState === "Running" && dns ? `https://${dns}` : null;
  } catch {
    return null;
  }
}
