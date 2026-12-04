import { execFile } from "node:child_process";
import { findOnPath } from "./util/which.js";

const TAILSCALE_TIMEOUT_MS = 3000;

interface TailscaleStatus {
  Self?: { DNSName?: string; Online?: boolean };
  BackendState?: string;
}

/** `https://<machine>.<tailnet>.ts.net` from `tailscale status --json`, or null. */
export function detectTailscaleUrl(): Promise<string | null> {
  const bin = findOnPath("tailscale");
  if (!bin) return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(bin, ["status", "--json"], { timeout: TAILSCALE_TIMEOUT_MS }, (err, stdout) => {
      if (err) return resolve(null);
      try {
        const s = JSON.parse(stdout) as TailscaleStatus;
        const dns = s.Self?.DNSName?.replace(/\.$/, "");
        resolve(s.BackendState === "Running" && dns ? `https://${dns}` : null);
      } catch {
        resolve(null);
      }
    });
  });
}
