import { readFileSync } from "node:fs";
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

  it("fails on a taken port before touching the running daemon's admin secret", async () => {
    const home = join(t.dir, "home");
    new ConfigStore(home).init();
    first = await startDaemon({ home, port: 0, adapters: [idle], log: () => {} });
    const secret = readFileSync(join(home, "admin.secret"), "utf8");
    await expect(startDaemon({ home, port: first.port, adapters: [idle], log: () => {} })).rejects.toMatchObject({ code: "EADDRINUSE" });
    expect(readFileSync(join(home, "admin.secret"), "utf8")).toBe(secret);
  });
});
