import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { claimPort, isJarvisAt } from "../src/daemon/standby.js";

const servers: Server[] = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

async function stub(body: unknown, status = 200): Promise<number> {
  const s = createServer((_req, res) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return (s.address() as AddressInfo).port;
}

const inUse = (): Error => Object.assign(new Error("listen EADDRINUSE"), { code: "EADDRINUSE" });

describe("isJarvisAt", () => {
  it("is true for a Jarvis health answer", async () => {
    expect(await isJarvisAt(await stub({ ok: true, name: "Mac", version: "0.1.0", protocol: 1, claude: { available: false } }))).toBe(true);
  });

  it("is false for some other server on the port", async () => {
    expect(await isJarvisAt(await stub({ hello: "world" }))).toBe(false);
    expect(await isJarvisAt(await stub("nope", 404))).toBe(false);
  });

  it("is false when nothing listens", async () => {
    const port = await stub({});
    servers.splice(0).forEach((s) => s.close());
    await new Promise((r) => setTimeout(r, 20));
    expect(await isJarvisAt(port)).toBe(false);
  });
});

describe("claimPort", () => {
  it("returns the first successful listen without waiting", async () => {
    const isOtherJarvis = vi.fn();
    await expect(claimPort(async () => "bound", { isOtherJarvis, log: () => undefined, retryMs: 5, sleep: async () => undefined })).resolves.toBe("bound");
    expect(isOtherJarvis).not.toHaveBeenCalled();
  });

  it("waits, logging once, while another Jarvis holds the port, then takes it", async () => {
    let tries = 0;
    const log = vi.fn();
    const sleep = vi.fn(async () => undefined);
    const result = await claimPort(
      async () => {
        tries += 1;
        if (tries < 4) throw inUse();
        return "bound";
      },
      { isOtherJarvis: async () => true, log, retryMs: 5000, sleep },
    );
    expect(result).toBe("bound");
    expect(tries).toBe(4);
    expect(sleep).toHaveBeenCalledWith(5000);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]![0]).toMatch(/Another Jarvis is already running/);
  });

  it("fails as before when the port belongs to something that is not Jarvis", async () => {
    await expect(claimPort(async () => Promise.reject(inUse()), { isOtherJarvis: async () => false, log: () => undefined, retryMs: 5, sleep: async () => undefined })).rejects.toThrow(/EADDRINUSE/);
  });

  it("does not wait on other listen errors", async () => {
    const err = Object.assign(new Error("listen EACCES"), { code: "EACCES" });
    const isOtherJarvis = vi.fn();
    await expect(claimPort(async () => Promise.reject(err), { isOtherJarvis, log: () => undefined, retryMs: 5, sleep: async () => undefined })).rejects.toThrow(/EACCES/);
    expect(isOtherJarvis).not.toHaveBeenCalled();
  });

  it("gives up when the Jarvis it waited for is replaced by something else on the port", async () => {
    const answers = [true, true, false];
    let checks = 0;
    await expect(
      claimPort(async () => Promise.reject(inUse()), {
        isOtherJarvis: async () => answers[Math.min(checks++, answers.length - 1)]!,
        log: () => undefined,
        retryMs: 5,
        recheckEvery: 2,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow(/EADDRINUSE/);
    expect(checks).toBe(3);
  });
});

