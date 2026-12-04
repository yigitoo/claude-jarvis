import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { SpeechEngineStatus } from "@superskill/protocol";
import { ConfigSchema } from "../src/config/schema.js";
import { ModelCatalog } from "../src/speech/catalog.js";
import { ModelStore } from "../src/speech/model-store.js";
import { defaultHexDiscoveryPath, HexEngine } from "../src/speech/providers/hex.js";
import { ParakeetEngine } from "../src/speech/providers/parakeet.js";
import { SpeechService, type SpeechConfig } from "../src/speech/speech-service.js";
import type { EngineTranscript, SpeechEngine, TranscribeOptions } from "../src/speech/types.js";
import { silenceWav, tmpDir } from "./helpers.js";

const TOKEN = "hex_test_token";
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

interface HexReply {
  status: number;
  body: unknown;
}

/** A loopback stand-in for Hex's local API (GET /health, POST /transcriptions). */
async function fakeHex(reply: () => HexReply, apiVersion = "2") {
  const seen: Array<{ url: string; auth?: string; type?: string; bytes: number }> = [];
  const server: Server = createServer((req: IncomingMessage, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const send = (status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(401).end();
      if (req.url === "/health") return send(200, { version: "test", apiVersion });
      seen.push({ url: req.url ?? "", auth: req.headers.authorization, type: req.headers["content-type"], bytes: Buffer.concat(chunks).length });
      const r = reply();
      return send(r.status, r.body);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  cleanups.push(() => new Promise<void>((r) => server.close(() => r())));
  return { port: (server.address() as AddressInfo).port, seen };
}

/** Records calls; stands in for whisper-server. */
class StubWhisper implements SpeechEngine {
  readonly id = "whisper-server" as const;
  calls = 0;
  async status(): Promise<SpeechEngineStatus> {
    return { id: this.id, available: true, state: "ready" };
  }
  async transcribe(_wav: Uint8Array, o: TranscribeOptions): Promise<EngineTranscript> {
    this.calls++;
    return { text: "from whisper", language: o.language ?? null };
  }
  async dispose(): Promise<void> {}
}

function setup(opts: { enabled?: boolean; port?: number; discovery?: boolean } = {}) {
  const t = tmpDir("jarvis-hex-");
  cleanups.push(t.cleanup);
  const discoveryPath = join(t.dir, "local-api.json");
  if (opts.discovery !== false && opts.port) writeFileSync(discoveryPath, JSON.stringify({ port: opts.port, token: TOKEN, apiVersion: "2" }));
  const cfg: SpeechConfig = ConfigSchema.parse({ speech: { hex: { enabled: opts.enabled ?? true, model: "parakeet_v3", discoveryPath } } }).speech;
  const hex = new HexEngine({ enabled: () => cfg.hex.enabled, model: () => cfg.hex.model, discoveryPath: () => discoveryPath });
  const whisper = new StubWhisper();
  const service = new SpeechService({
    config: () => cfg,
    store: new ModelStore(join(t.dir, "models"), new ModelCatalog([])),
    whisper,
    hex,
    parakeet: new ParakeetEngine({ enabled: () => false, binary: () => null, model: () => ({ id: "none", path: null, languages: [] }) }),
    vocabulary: () => ({ terms: [], workspaces: [], projects: [], agents: [] }),
  });
  return { service, whisper, hex };
}

describe("Hex provider", () => {
  it("transcribes through Hex's POST /transcriptions when enabled and healthy", async () => {
    const h = await fakeHex(() => ({ status: 200, body: { transcript: " merhaba dunya ", durationMs: 1000 } }));
    const { service, whisper } = setup({ port: h.port });
    const r = await service.transcribe(silenceWav(), { language: "tr" });
    expect(r).toEqual({ text: "merhaba dunya", language: "tr", durationMs: 1000, engine: "hex" });
    expect(whisper.calls).toBe(0);
    expect(h.seen[0]).toMatchObject({ url: "/transcriptions?model=parakeet_v3&language=tr", auth: `Bearer ${TOKEN}`, type: "audio/wav", bytes: silenceWav().length });
    expect((await service.status()).engine).toBe("hex");
  });

  it.each([
    [409, "stream-busy"],
    [503, "model-not-loaded"],
    [409, "model-mismatch"],
  ])("falls back to whisper-server on %i %s", async (status, code) => {
    const h = await fakeHex(() => ({ status, body: { code } }));
    const { service, whisper } = setup({ port: h.port });
    const r = await service.transcribe(silenceWav(), {});
    expect(r.engine).toBe("whisper-server");
    expect(r.text).toBe("from whisper");
    expect(h.seen).toHaveLength(1);
    expect(whisper.calls).toBe(1);
  });

  it("falls back when Hex is not running, not installed or speaks another API version", async () => {
    const missing = setup({ discovery: false });
    expect((await missing.service.transcribe(silenceWav(), {})).engine).toBe("whisper-server");

    const dead = setup({ port: 1 });
    expect((await dead.service.transcribe(silenceWav(), {})).engine).toBe("whisper-server");

    const v3 = await fakeHex(() => ({ status: 200, body: { transcript: "x" } }), "3");
    const old = setup({ port: v3.port });
    expect((await old.service.transcribe(silenceWav(), {})).engine).toBe("whisper-server");
    expect(v3.seen).toHaveLength(0);
    expect(await old.hex.status()).toMatchObject({ available: false, state: "unavailable" });
  });

  it("is opt-in: never called unless speech.hex.enabled", async () => {
    const h = await fakeHex(() => ({ status: 200, body: { transcript: "x" } }));
    const { service, whisper } = setup({ port: h.port, enabled: false });
    expect((await service.transcribe(silenceWav(), {})).engine).toBe("whisper-server");
    expect(h.seen).toHaveLength(0);
    expect(whisper.calls).toBe(1);
    expect((await service.status()).engines.map((e) => e.id)).toEqual(["whisper-server"]);
  });

  it("does not hide real errors behind the fallback", async () => {
    const h = await fakeHex(() => ({ status: 400, body: { code: "invalid-audio" } }));
    const { service, whisper } = setup({ port: h.port });
    await expect(service.transcribe(silenceWav(), {})).rejects.toMatchObject({ code: "speech_failed", message: expect.stringContaining("invalid-audio") });
    expect(whisper.calls).toBe(0);
  });

  it("knows Hex's discovery file location per platform", () => {
    expect(defaultHexDiscoveryPath("darwin", {}, "/Users/me")).toBe("/Users/me/Library/Application Support/hex/local-api.json");
    expect(defaultHexDiscoveryPath("linux", { XDG_DATA_HOME: "/xdg" }, "/home/me")).toBe("/xdg/hex/local-api.json");
    expect(defaultHexDiscoveryPath("linux", {}, "/home/me")).toBe("/home/me/.local/share/hex/local-api.json");
  });
});
