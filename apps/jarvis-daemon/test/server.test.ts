import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigStore } from "../src/config/config.js";
import { startDaemon, type RunningDaemon } from "../src/daemon/server.js";
import { FakeAdapter, tmpDir } from "./helpers.js";

const idle = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "" };
});

describe("startDaemon", () => {
  let first: RunningDaemon | undefined;
  const t = tmpDir();
  afterEach(async () => {
    await first?.close();
    t.cleanup();
  });

  it("stands by on a port another Jarvis holds, without touching its admin secret, then takes over", async () => {
    const home = join(t.dir, "home");
    new ConfigStore(home).init();
    first = await startDaemon({ home, port: 0, adapters: [idle], log: () => {} });
    const secret = readFileSync(join(home, "admin.secret"), "utf8");
    const lines: string[] = [];
    let second: RunningDaemon | undefined;
    const starting = startDaemon({ home, port: first.port, adapters: [idle], log: (l) => lines.push(l), standbyRetryMs: 20 }).then((d) => (second = d));
    await new Promise((r) => setTimeout(r, 200));
    expect(second).toBeUndefined();
    expect(readFileSync(join(home, "admin.secret"), "utf8")).toBe(secret);
    expect(lines.filter((l) => /Another Jarvis/.test(l))).toHaveLength(1);
    await first.close();
    first = await starting;
    expect(first.port).toBeGreaterThan(0);
    expect(readFileSync(join(home, "admin.secret"), "utf8")).not.toBe(secret);
  });

  it("still fails at once on a port held by something that is not Jarvis", async () => {
    const other = createServer((_q, r) => r.end("hi"));
    await new Promise<void>((r) => other.listen(0, "127.0.0.1", r));
    const port = (other.address() as AddressInfo).port;
    const home = join(t.dir, "home2");
    new ConfigStore(home).init();
    try {
      await expect(startDaemon({ home, port, adapters: [idle], log: () => {} })).rejects.toMatchObject({ code: "EADDRINUSE" });
    } finally {
      other.close();
    }
  });
});
