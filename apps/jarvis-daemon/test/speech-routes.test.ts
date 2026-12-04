import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ProblemSchema, SPEECH_UPLOAD_MAX_BYTES, SpeechDownloadProgressSchema, SpeechStatusSchema, TranscriptionResultSchema } from "@superskill/protocol";
import { ADMIN_HEADER, adminRoutes } from "../src/admin/contract.js";
import { pathsFor } from "../src/config/paths.js";
import { createContainer, type Container } from "../src/daemon/container.js";
import { startDaemon } from "../src/daemon/server.js";
import { createApp } from "../src/http/app.js";
import { ModelCatalog, type CatalogEntry } from "../src/speech/catalog.js";
import type { SpeechOverrides } from "../src/speech/create.js";
import type { Fetcher } from "../src/speech/model-store.js";
import { encodeWav } from "../src/speech/wav.js";
import { FakeAdapter, body, fakeWhisperServer, makeWorkspace, silenceWav, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

const WEIGHTS = Buffer.from("fake ggml weights");
const sha = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
const tinyModel: CatalogEntry = {
  id: "tiny-test",
  name: "Tiny",
  kind: "whisper",
  repository: "example/models",
  revision: "0123456789abcdef0123456789abcdef01234567",
  filename: "ggml-tiny.bin",
  bytes: WEIGHTS.length,
  sha256: sha(WEIGHTS),
  license: "MIT",
  languages: ["en"],
  multilingual: true,
};
const offlineFetch: Fetcher = async () => new Response(new Uint8Array(WEIGHTS), { status: 200 });

/** No system whisper-server, no network: tests see exactly the binary and catalog they set up. */
const isolated: SpeechOverrides = { lookupEnv: { PATH: "" }, binaryDirs: [], catalog: new ModelCatalog([tinyModel]), fetcher: offlineFetch };

function setup() {
  const t = tmpDir();
  const home = join(t.dir, "home");
  const container: Container = createContainer({ home, adapters: [quick], adminSecret: null, speech: isolated });
  container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  container.config.update((c) => {
    c.speech.model = "tiny-test";
    c.speech.vadModel = null;
  });
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
  const { token } = container.deps.devices.create("Test phone");
  const auth = { Authorization: `Bearer ${token}` };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  const wav = (body: Uint8Array | string, headers: Record<string, string> = {}, path = "/v1/speech/transcriptions") =>
    app.request(path, { method: "POST", headers: { ...auth, "Content-Type": "audio/wav", ...headers }, body });
  return { container, app, auth, wav, dir: t.dir };
}

async function expectProblem(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toContain("application/problem+json");
  const p = ProblemSchema.parse(await res.json());
  if (code) expect(p.code).toBe(code);
  return p;
}

describe("speech routes: auth", () => {
  it("require a device token", async () => {
    const { app } = setup();
    await expectProblem(await app.request("/v1/speech/status"), 401, "unauthorized");
    await expectProblem(await app.request("/v1/speech/transcriptions", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: silenceWav() }), 401, "unauthorized");
    await expectProblem(await app.request("/v1/speech/models/tiny-test/download", { method: "POST" }), 401, "unauthorized");
  });

  it("refuse cross-origin requests", async () => {
    const { wav } = setup();
    await expectProblem(await wav(silenceWav(), { Origin: "https://evil.example" }), 403, "forbidden");
  });
});

describe("speech routes: body limit and media type", () => {
  it("accepts more than the default JSON limit but caps uploads at 25 MB", async () => {
    const { wav } = setup();
    // 1 MB WAV is past the 256 KB default limit and must reach the engine (which is missing here).
    await expectProblem(await wav(encodeWav(new Int16Array(512 * 1024))), 503, "speech_unavailable");
    await expectProblem(await wav(new Uint8Array(SPEECH_UPLOAD_MAX_BYTES + 1)), 413, "payload_too_large");
  });

  it("refuses non-WAV bodies and media types", async () => {
    const { wav } = setup();
    await expectProblem(await wav(silenceWav(), { "Content-Type": "audio/webm" }), 415, "unsupported_media_type");
    await expectProblem(await wav("definitely not RIFF"), 415, "unsupported_media_type");
    await expectProblem(await wav(silenceWav(), {}, "/v1/speech/transcriptions?language=not a language"), 422, "validation_failed");
  });
});

describe("speech routes: missing engine", () => {
  it("status explains what to install, transcription answers 503 with the same hint", async () => {
    const { app, auth, wav } = setup();
    const s = await body(app.request("/v1/speech/status", { headers: auth }), SpeechStatusSchema);
    expect(s).toMatchObject({ enabled: true, ready: false, engine: null });
    expect(s.hint).toContain("brew install whisper-cpp");
    expect(s.models).toEqual([expect.objectContaining({ id: "tiny-test", installed: false, verified: false, selected: true })]);
    const p = await expectProblem(await wav(silenceWav()), 503, "speech_unavailable");
    expect(p.detail).toContain("brew install whisper-cpp");
  });

  it("with the binary but no model, says how to download it", async () => {
    const { container, wav, dir } = setup();
    const bin = fakeWhisperServer(dir);
    container.config.update((c) => (c.speech.binaryPath = bin));
    const p = await expectProblem(await wav(silenceWav()), 503, "speech_model_missing");
    expect(p.detail).toContain("jarvis speech download tiny-test");
  });

  it("is disabled by config", async () => {
    const { container, wav } = setup();
    container.config.update((c) => (c.speech.enabled = false));
    await expectProblem(await wav(silenceWav()), 503, "speech_unavailable");
  });
});

describe("speech routes: download and transcribe end to end", () => {
  it("downloads a pinned model (202 + progress), then transcribes through whisper-server with the vocabulary", async () => {
    const { container, app, auth, wav, dir } = setup();
    container.config.update((c) => {
      c.speech.binaryPath = fakeWhisperServer(dir);
      c.speech.vocabulary = ["Kubernetes"];
    });
    await expectProblem(await app.request("/v1/speech/models/nope/download", { method: "POST", headers: auth }), 404, "not_found");
    const started = await app.request("/v1/speech/models/tiny-test/download", { method: "POST", headers: auth });
    expect(started.status).toBe(202);
    SpeechDownloadProgressSchema.parse(await started.json());
    for (let i = 0; i < 100 && !(await body(app.request("/v1/speech/status", { headers: auth }), SpeechStatusSchema)).ready; i++) await new Promise((r) => setTimeout(r, 20));
    const s = await body(app.request("/v1/speech/status", { headers: auth }), SpeechStatusSchema);
    expect(s).toMatchObject({ ready: true, engine: "whisper-server" });
    expect(s.models[0]).toMatchObject({ verified: true, download: { state: "done" } });
    expect(readFileSync(join(pathsFor(join(dir, "home")).modelsDir, "ggml-tiny.bin"))).toEqual(WEIGHTS);

    const r = await body(wav(silenceWav(), {}, "/v1/speech/transcriptions?language=tr&prompt=deploy%20notes"), TranscriptionResultSchema);
    expect(r).toMatchObject({ engine: "whisper-server", language: "en", durationMs: 1000 });
    expect(r.text).toContain("lang=tr");
    expect(r.text).toContain("prompt=Kubernetes, Jarvis, Proj, Fake Claude. deploy notes");
  });
});

describe("speech admin routes (CLI)", () => {
  it("need the local admin secret", async () => {
    const t = tmpDir();
    const home = join(t.dir, "home");
    const daemon = await startDaemon({ home, port: 0, adapters: [quick], log: () => {}, speech: isolated });
    cleanups.push(async () => {
      await daemon.close();
      t.cleanup();
    });
    const secret = readFileSync(pathsFor(home).adminSecret, "utf8").trim();
    expect((await fetch(daemon.url + adminRoutes.speechStatus)).status).toBe(403);
    const ok = await fetch(daemon.url + adminRoutes.speechStatus, { headers: { [ADMIN_HEADER]: secret } });
    expect(SpeechStatusSchema.parse(await ok.json()).ready).toBe(false);
    const res = await fetch(daemon.url + adminRoutes.speechTranscribe, { method: "POST", headers: { [ADMIN_HEADER]: secret, "Content-Type": "audio/wav" }, body: silenceWav() });
    expect(res.status).toBe(503);
  });
});
