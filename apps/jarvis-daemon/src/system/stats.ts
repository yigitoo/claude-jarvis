import { execFile } from "node:child_process";
import { statfs } from "node:fs/promises";
import { cpus, freemem, homedir, platform, totalmem, uptime } from "node:os";
import type { SystemStats } from "@superskill/protocol";

/** Below this a CPU delta is noise; the sampler waits this long for a second reading instead. */
const MIN_CPU_WINDOW_MS = 200;
const EXEC_TIMEOUT_MS = 2_000;
/** Battery changes slowly and `pmset` is a process spawn: read it at most this often. */
const BATTERY_TTL_MS = 30_000;

const clamp = (n: number): number => Math.min(100, Math.max(0, Math.round(n * 10) / 10));

interface CpuTimes {
  idle: number;
  total: number;
  at: number;
}

function cpuTimes(): CpuTimes {
  let idle = 0;
  let total = 0;
  for (const c of cpus()) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.irq + t.idle;
  }
  return { idle, total, at: Date.now() };
}

/** Busy share between two readings, 0-100. */
export function cpuPercentBetween(a: CpuTimes, b: CpuTimes): number {
  const total = b.total - a.total;
  if (total <= 0) return 0;
  return clamp(((total - (b.idle - a.idle)) / total) * 100);
}

/**
 * macOS `vm_stat` -> bytes in use the way Activity Monitor's "Memory Used" counts them:
 * app memory (anonymous minus purgeable) + wired + compressed. null if the output is unfamiliar.
 */
export function parseVmStat(out: string): number | null {
  const page = /page size of (\d+) bytes/.exec(out);
  const pages = (label: string): number | null => {
    const m = new RegExp(`^${label}:\\s+(\\d+)\\.`, "m").exec(out);
    return m ? Number(m[1]) : null;
  };
  const anonymous = pages("Anonymous pages");
  const purgeable = pages("Pages purgeable") ?? 0;
  const wired = pages("Pages wired down");
  const compressed = pages("Pages occupied by compressor") ?? 0;
  if (!page || anonymous === null || wired === null) return null;
  return (Math.max(0, anonymous - purgeable) + wired + compressed) * Number(page[1]);
}

/** `pmset -g batt` -> percent and charging; null without an internal battery. */
export function parsePmsetBatt(out: string): { percent: number; charging: boolean } | null {
  const m = /InternalBattery[^\n]*?\t(\d{1,3})%;\s*([a-zA-Z ]+);/.exec(out);
  if (!m) return null;
  const state = m[2]!.trim().toLowerCase();
  return { percent: clamp(Number(m[1])), charging: state === "charging" || state === "finishing charge" };
}

function run(bin: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: EXEC_TIMEOUT_MS }, (err, stdout) => resolve(err ? null : stdout));
  });
}

async function memoryUsed(): Promise<number> {
  const total = totalmem();
  if (platform() === "darwin") {
    const out = await run("/usr/bin/vm_stat", []);
    const used = out ? parseVmStat(out) : null;
    if (used !== null) return Math.min(used, total);
  }
  return total - freemem();
}

async function disk(path: string): Promise<SystemStats["disk"]> {
  try {
    const s = await statfs(path);
    const totalBytes = s.blocks * s.bsize;
    if (totalBytes <= 0) return null;
    const usedBytes = totalBytes - s.bavail * s.bsize;
    return { usedBytes, totalBytes, percent: clamp((usedBytes / totalBytes) * 100) };
  } catch {
    return null;
  }
}

export interface SystemStatsReader {
  read(): Promise<SystemStats>;
}

/** Reads this computer's load on request; the CPU figure is the share since the last request. */
export function createSystemStats(opts: { diskPath?: string } = {}): SystemStatsReader {
  let last: CpuTimes | null = null;
  let battery: { value: SystemStats["battery"]; at: number } | null = null;

  async function cpuPercent(): Promise<number> {
    let prev = last;
    if (!prev || Date.now() - prev.at < MIN_CPU_WINDOW_MS) {
      prev = cpuTimes();
      await new Promise((r) => setTimeout(r, MIN_CPU_WINDOW_MS));
    }
    const now = cpuTimes();
    last = now;
    return cpuPercentBetween(prev, now);
  }

  async function readBattery(): Promise<SystemStats["battery"]> {
    if (platform() !== "darwin") return null;
    if (battery && Date.now() - battery.at < BATTERY_TTL_MS) return battery.value;
    const out = await run("/usr/bin/pmset", ["-g", "batt"]);
    const value = out ? parsePmsetBatt(out) : null;
    battery = { value, at: Date.now() };
    return value;
  }

  return {
    async read() {
      const [percent, usedBytes, d, b] = await Promise.all([cpuPercent(), memoryUsed(), disk(opts.diskPath ?? homedir()), readBattery()]);
      const totalBytes = totalmem();
      const info = cpus();
      return {
        at: new Date().toISOString(),
        cpu: { percent, cores: info.length, model: info[0]?.model?.trim() || undefined },
        memory: { usedBytes, totalBytes, percent: clamp((usedBytes / totalBytes) * 100) },
        disk: d,
        battery: b,
        uptimeSec: Math.round(uptime()),
      };
    },
  };
}
