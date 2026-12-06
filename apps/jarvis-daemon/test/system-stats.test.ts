import { afterEach, describe, expect, it } from "vitest";
import { SystemStatsSchema } from "@superskill/protocol";
import { createContainer } from "../src/daemon/container.js";
import { createApp } from "../src/http/app.js";
import { cpuPercentBetween, parsePmsetBatt, parseVmStat } from "../src/system/stats.js";
import { tmpDir } from "./helpers.js";
import { join } from "node:path";

const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                     5030.
Pages active:                                 260647.
Pages wired down:                             165488.
Pages purgeable:                               14652.
Anonymous pages:                              358042.
Pages occupied by compressor:                 319698.
`;

describe("system stats parsing", () => {
  it("counts app + wired + compressed memory from vm_stat", () => {
    expect(parseVmStat(VM_STAT)).toBe((358042 - 14652 + 165488 + 319698) * 16384);
  });

  it("returns null for unfamiliar vm_stat output", () => {
    expect(parseVmStat("nothing here")).toBeNull();
  });

  it("reads percent and charging state from pmset", () => {
    expect(parsePmsetBatt("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t6%; discharging; 0:12 remaining present: true\n")).toEqual({ percent: 6, charging: false });
    expect(parsePmsetBatt("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t81%; charging; 1:02 remaining present: true\n")).toEqual({ percent: 81, charging: true });
    expect(parsePmsetBatt("Now drawing from 'AC Power'\n")).toBeNull();
  });

  it("computes the busy share between two CPU readings", () => {
    expect(cpuPercentBetween({ idle: 100, total: 200, at: 0 }, { idle: 150, total: 400, at: 1 })).toBe(75);
    expect(cpuPercentBetween({ idle: 1, total: 1, at: 0 }, { idle: 1, total: 1, at: 1 })).toBe(0);
  });
});

describe("GET /v1/system/stats", () => {
  const cleanups: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    for (const c of cleanups.splice(0)) await c();
  });

  it("needs a device and returns real readings", async () => {
    const t = tmpDir();
    const container = createContainer({ home: join(t.dir, "home"), adapters: [], adminSecret: null });
    cleanups.push(async () => {
      await container.shutdown();
      t.cleanup();
    });
    const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
    expect((await app.request("/v1/system/stats")).status).toBe(401);
    const { token } = container.deps.devices.create("Test phone");
    const res = await app.request("/v1/system/stats", { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    const s = SystemStatsSchema.parse(await res.json());
    expect(s.cpu.cores).toBeGreaterThan(0);
    expect(s.memory.totalBytes).toBeGreaterThan(0);
    expect(s.memory.usedBytes).toBeLessThanOrEqual(s.memory.totalBytes);
    expect(s.disk?.totalBytes ?? 1).toBeGreaterThan(0);
  });
});
