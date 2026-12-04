import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ProblemSchema, splitSpeechSentences, speakableText, TTS_TEXT_MAX_CHARS, TtsStatusSchema, ttsSupportsLanguage, type TtsStatus } from "@superskill/protocol";
import { ADMIN_HEADER, adminRoutes } from "../src/admin/contract.js";
import { ConfigStore } from "../src/config/config.js";
import { createContainer, type Container } from "../src/daemon/container.js";
import { startDaemon } from "../src/daemon/server.js";
import { ServiceError } from "../src/errors.js";
import { createApp } from "../src/http/app.js";
import { findMlxAudioServer, MLX_AUDIO_SERVER_ENV } from "../src/speech/binary.js";
import type { SpeechOverrides } from "../src/speech/create.js";
import { checkKokoroTts, enableKokoroTts } from "../src/speech/tts/setup.js";
import { huggingFaceCacheDir, isModelCached, KokoroMlxSynth, launcherPython, type KokoroMlxOptions } from "../src/speech/tts/kokoro-mlx.js";
import { chooseKokoroVoice, DEFAULT_KOKORO_MODEL, DEFAULT_KOKORO_VOICE, kokoroLangCode, KOKORO_VOICES } from "../src/speech/tts/kokoro-voices.js";
import { concatWav, encodeWav, parseWav } from "../src/speech/wav.js";
import { FakeAdapter, body, fakeHfCache, fakeMlxAudioServer, makeWorkspace, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

async function until(pred: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!pred()) {
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 20));
  }
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

type LogLine = { pid?: number; args?: string[]; origins?: string | null; request?: Record<string, unknown> };
const readLog = (log: string): LogLine[] => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as LogLine) : []);

describe("Kokoro languages and voices", () => {
  it("has no Turkish (Kokoro speaks en, es, fr, hi, it, pt-BR, ja, zh)", () => {
    expect(chooseKokoroVoice("bm_george", "tr")).toBeNull();
    expect(chooseKokoroVoice("bm_george", "tr-TR")).toBeNull();
    expect(chooseKokoroVoice("bm_george", "de")).toBeNull();
  });

  it("keeps the voice for its own language and plain English follows a British voice", () => {
    expect(chooseKokoroVoice("bm_george", undefined)).toEqual({ voice: "bm_george", langCode: "b" });
    expect(chooseKokoroVoice("bm_george", "en")).toEqual({ voice: "bm_george", langCode: "b" });
    expect(chooseKokoroVoice("am_michael", "en")).toEqual({ voice: "am_michael", langCode: "a" });
    expect(chooseKokoroVoice("bm_george", "en-US")).toEqual({ voice: "bm_george", langCode: "a" });
    expect(kokoroLangCode("en-AU", "bm_lewis")).toBe("b");
  });

  it("switches to that language's voice when the configured voice cannot speak it", () => {
    expect(chooseKokoroVoice("bm_george", "fr")).toEqual({ voice: "ff_siwis", langCode: "f" });
    expect(chooseKokoroVoice("bm_george", "ja")).toEqual({ voice: "jm_kumo", langCode: "j" });
    expect(chooseKokoroVoice("bm_george", "pt-BR")).toEqual({ voice: "pm_alex", langCode: "p" });
    expect(chooseKokoroVoice("bm_george", "zh-CN")).toEqual({ voice: "zm_yunxi", langCode: "z" });
    expect(chooseKokoroVoice("bm_george", "pt-PT")).toBeNull();
  });

  it("defaults to a British male voice that exists in the MLX repo", () => {
    expect(DEFAULT_KOKORO_VOICE).toBe("bm_george");
    expect(KOKORO_VOICES).toContain("bm_george");
    expect(KOKORO_VOICES).toContain("bm_lewis");
    expect(DEFAULT_KOKORO_MODEL).toBe("mlx-community/Kokoro-82M-bf16");
  });
});

describe("sentence splitting and speakable text", () => {
  it("splits sentences, keeping abbreviations and decimals", () => {
    expect(splitSpeechSentences("Hello there. Version 3.5 is out! Is Dr. Smith in? Yes")).toEqual(["Hello there.", "Version 3.5 is out!", "Is Dr. Smith in?", "Yes"]);
    expect(splitSpeechSentences("Merhaba efendim. Testler geçti, vb. her şey yolunda.\nİkinci satır")).toEqual(["Merhaba efendim.", "Testler geçti, vb. her şey yolunda.", "İkinci satır"]);
    expect(splitSpeechSentences("  ")).toEqual([]);
  });

  it("splits text without punctuation under the request limit", () => {
    const long = Array.from({ length: 400 }, (_, i) => `word${i}`).join(" ");
    const parts = splitSpeechSentences(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= TTS_TEXT_MAX_CHARS)).toBe(true);
    expect(parts.join(" ")).toBe(long);
  });

  it("speaks only the summary before the first heading, without markdown or code", () => {
    const md = "Done, **all 12 tests** pass. See [the PR](https://x.y/1).\n```ts\ncode()\n```\nRun `npm test`.\n\n## Digest\n- files";
    expect(speakableText(md)).toBe("Done, all 12 tests pass. See the PR.\nRun npm test.");
  });

  it("tells the app when to fall back to speechSynthesis", () => {
    const ready: TtsStatus = { provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx", state: "ready", voice: "bm_george", speed: 1, languages: ["en", "en-GB", "pt-BR"], voices: [] };
    expect(ttsSupportsLanguage(ready, "en-GB")).toBe(true);
    expect(ttsSupportsLanguage(ready, "en-AU")).toBe(true);
    expect(ttsSupportsLanguage(ready, "tr")).toBe(false);
    expect(ttsSupportsLanguage({ ...ready, ready: false, engine: null }, "en")).toBe(false);
  });

  it("joins per-sentence WAVs into one file", () => {
    const a = encodeWav(new Int16Array(100), 24_000);
    const b = encodeWav(new Int16Array(300), 24_000);
    const joined = concatWav([a, b]);
    expect(parseWav(joined)).toMatchObject({ sampleRate: 24_000, durationMs: Math.round((400 / 24_000) * 1000) });
    expect(() => concatWav([a, encodeWav(new Int16Array(10), 16_000)])).toThrow(ServiceError);
  });
});

describe("mlx-audio discovery", () => {
  it("prefers config binary, then config python, then the env override, then PATH", () => {
    const t = tmpDir();
    cleanups.push(t.cleanup);
    const bin = fakeMlxAudioServer(t.dir);
    const env = { PATH: t.dir };
    expect(findMlxAudioServer({ binaryPath: bin, python: process.execPath, env, extraDirs: [] })).toEqual({ bin, prefix: [] });
    expect(findMlxAudioServer({ binaryPath: null, python: process.execPath, env, extraDirs: [] })).toEqual({ bin: process.execPath, prefix: ["-m", "mlx_audio.server"] });
    expect(findMlxAudioServer({ binaryPath: null, python: null, env: { PATH: "", [MLX_AUDIO_SERVER_ENV]: bin }, extraDirs: [] })).toEqual({ bin, prefix: [] });
    expect(findMlxAudioServer({ binaryPath: null, python: null, env, extraDirs: [] })).toEqual({ bin, prefix: [] });
    expect(findMlxAudioServer({ binaryPath: null, python: null, env: { PATH: "" }, extraDirs: [] })).toBeNull();
    expect(findMlxAudioServer({ binaryPath: join(t.dir, "nope"), python: null, env, extraDirs: [] })).toBeNull();
  });

  it("finds the Python behind an entry point's shebang", () => {
    const t = tmpDir();
    cleanups.push(t.cleanup);
    const script = join(t.dir, "mlx_audio.server");
    writeFileSync(script, "#!/Users/me/.local/share/uv/tools/mlx-audio/bin/python3\nimport sys\n");
    expect(launcherPython({ bin: script, prefix: [] })).toBe("/Users/me/.local/share/uv/tools/mlx-audio/bin/python3");
    expect(launcherPython({ bin: "/opt/py/bin/python3.12", prefix: ["-m", "mlx_audio.server"] })).toBe("/opt/py/bin/python3.12");
    expect(launcherPython({ bin: fakeMlxAudioServer(t.dir), prefix: [] })).toBeNull(); // node shebang: no probe
  });

  it("finds the Hugging Face cache like huggingface_hub", () => {
    expect(huggingFaceCacheDir({ HF_HUB_CACHE: "/c" }, "/h")).toBe("/c");
    expect(huggingFaceCacheDir({ HF_HOME: "/hf" }, "/h")).toBe(join("/hf", "hub"));
    expect(huggingFaceCacheDir({}, "/h")).toBe(join("/h", ".cache", "huggingface", "hub"));
    const t = tmpDir();
    cleanups.push(t.cleanup);
    expect(isModelCached(DEFAULT_KOKORO_MODEL, { HF_HUB_CACHE: fakeHfCache(t.dir, DEFAULT_KOKORO_MODEL) })).toBe(true);
    expect(isModelCached("mlx-community/Kokoro-82M-8bit", { HF_HUB_CACHE: join(t.dir, "hf-cache") })).toBe(false);
  });
});

function synthSetup(over: Partial<KokoroMlxOptions> = {}, env: Record<string, string> = {}) {
  const t = tmpDir("jarvis-tts-");
  const bin = fakeMlxAudioServer(t.dir);
  const log = join(t.dir, "mlx.jsonl");
  const cache = fakeHfCache(t.dir, DEFAULT_KOKORO_MODEL);
  const synth = new KokoroMlxSynth({
    enabled: () => true,
    launcher: () => ({ bin, prefix: [] }),
    model: () => DEFAULT_KOKORO_MODEL,
    idleMs: () => 60_000,
    platform: () => "darwin-arm64",
    probe: async () => null,
    env: { ...process.env, HF_HUB_CACHE: cache, FAKE_MLX_LOG: log, ...env },
    backoffMinMs: 10,
    backoffMaxMs: 50,
    ...over,
  });
  cleanups.push(() => t.cleanup());
  cleanups.push(() => synth.dispose());
  return { synth, bin, log: () => readLog(log), dir: t.dir };
}

describe("KokoroMlxSynth status reasons", () => {
  it("explains each reason it cannot speak", async () => {
    const off = synthSetup({ enabled: () => false });
    expect(await off.synth.status()).toMatchObject({ available: false, state: "disabled" });
    const linux = synthSetup({ platform: () => "linux-x64" });
    expect((await linux.synth.status()).detail).toContain("needs macOS on Apple Silicon (this computer is linux-x64)");
    const missing = synthSetup({ launcher: () => null });
    expect(await missing.synth.status()).toMatchObject({ available: false, detail: "mlx-audio not found", hint: expect.stringContaining("mlx-audio[server]") });
    const noMisaki = synthSetup({ probe: async () => "missing Python modules: misaki" });
    expect((await noMisaki.synth.status()).detail).toContain("missing Python modules: misaki");
    const uncached = synthSetup({ model: () => "mlx-community/Kokoro-82M-4bit" });
    const s = await uncached.synth.status();
    expect(s.detail).toContain("not in the Hugging Face cache");
    expect(s.hint).toContain("mlx_audio.tts.generate --model mlx-community/Kokoro-82M-4bit");
    expect(s.languages).toEqual([]);
  });

  it("reports its languages when ready, without starting the server", async () => {
    const { synth, log } = synthSetup();
    const s = await synth.status();
    expect(s).toMatchObject({ available: true, state: "stopped" });
    expect(s.languages).toEqual(expect.arrayContaining(["en", "en-GB", "es", "fr", "hi", "it", "pt-BR", "ja", "zh"]));
    expect(s.languages).not.toContain("tr");
    expect(synth.pid).toBeNull();
    expect(log()).toHaveLength(0);
  });

  it("caches the module probe", async () => {
    let probes = 0;
    const { synth } = synthSetup({ probe: async () => (probes++, null) });
    await synth.status();
    await synth.status();
    expect(probes).toBe(1);
  });
});

describe("KokoroMlxSynth lifecycle against a fake mlx_audio.server", () => {
  it("starts lazily on loopback, sends an OpenAI-style WAV request and stays warm", async () => {
    const { synth, log } = synthSetup();
    const wav = await synth.synthesize("Good evening.", { voice: "bm_george", speed: 1.1 });
    expect(parseWav(wav).sampleRate).toBe(24_000);
    const pid = synth.pid as number;
    expect(alive(pid)).toBe(true);
    await synth.synthesize("Bonjour.", { voice: "bm_george", speed: 1, lang: "fr" });
    expect(synth.pid).toBe(pid);
    const lines = log();
    const starts = lines.filter((l) => l.args);
    expect(starts).toHaveLength(1);
    expect(starts[0]!.args).toEqual(expect.arrayContaining(["--host", "127.0.0.1", "--port"]));
    expect(starts[0]!.origins).toBe("http://jarvis-daemon.invalid");
    const reqs = lines.filter((l) => l.request).map((l) => l.request);
    expect(reqs[0]).toEqual({ model: DEFAULT_KOKORO_MODEL, input: "Good evening.", voice: "bm_george", speed: 1.1, lang_code: "b", response_format: "wav" });
    expect(reqs[1]).toMatchObject({ voice: "ff_siwis", lang_code: "f" });
    expect((await synth.status()).state).toBe("ready");
  });

  it("refuses Turkish without starting the server", async () => {
    const { synth, log } = synthSetup();
    const err = await synth.synthesize("Merhaba efendim.", { voice: "bm_george", speed: 1, lang: "tr" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceError);
    expect(err).toMatchObject({ status: 422, code: "tts_language_unsupported" });
    expect(synth.pid).toBeNull();
    expect(log()).toHaveLength(0);
  });

  it("stops after the idle timeout and respawns on the next request", async () => {
    const { synth, log } = synthSetup({ idleMs: () => 150 });
    await synth.synthesize("One.", { voice: "bm_george", speed: 1 });
    const pid = synth.pid as number;
    await until(() => !alive(pid));
    expect((await synth.status()).state).toBe("stopped");
    await synth.synthesize("Two.", { voice: "bm_george", speed: 1 });
    expect(synth.pid).not.toBe(pid);
    expect(log().filter((l) => l.args)).toHaveLength(2);
  });

  it("kills the child on dispose", async () => {
    const { synth } = synthSetup();
    await synth.synthesize("Hello.", { voice: "bm_george", speed: 1 });
    const pid = synth.pid as number;
    await synth.dispose();
    expect(synth.pid).toBeNull();
    await until(() => !alive(pid));
  });

  it("reports a crashing server with its output, and a server error as tts_failed", async () => {
    const crash = synthSetup({}, { FAKE_MLX_CRASH: "1" });
    const err = await crash.synth.synthesize("Hello.", { voice: "bm_george", speed: 1 }).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 502, code: "tts_failed" });
    expect((err as Error).message).toContain("No module named 'misaki'");
    expect((await crash.synth.status()).state).toBe("failed");

    const { synth } = synthSetup();
    await expect(synth.synthesize("fail please", { voice: "bm_george", speed: 1 })).rejects.toMatchObject({ code: "tts_failed", message: expect.stringContaining("HTTP 500") });
  });
});

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

function routeSetup(kokoro: boolean) {
  const t = tmpDir();
  const bin = fakeMlxAudioServer(t.dir);
  const cache = fakeHfCache(t.dir, DEFAULT_KOKORO_MODEL);
  const overrides: SpeechOverrides = { lookupEnv: { PATH: "" }, binaryDirs: [], tts: { platform: () => "darwin-arm64", probe: async () => null, env: { ...process.env, HF_HUB_CACHE: cache } } };
  const container: Container = createContainer({ home: join(t.dir, "home"), adapters: [quick], adminSecret: null, speech: overrides });
  container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  if (kokoro) {
    container.config.update((c) => {
      c.speech.tts.provider = "kokoro-mlx";
      c.speech.tts.binaryPath = bin;
    });
  }
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
  const { token } = container.deps.devices.create("Test phone");
  const auth = { Authorization: `Bearer ${token}` };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  const say = (payload: unknown, headers: Record<string, string> = auth) =>
    app.request("/v1/speech/tts", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
  return { container, app, auth, say, bin, overrides };
}

async function expectProblem(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  const p = ProblemSchema.parse(await res.json());
  if (code) expect(p.code).toBe(code);
  return p;
}

describe("text-to-speech routes", () => {
  it("require a paired device", async () => {
    const { app, say } = routeSetup(true);
    await expectProblem(await app.request("/v1/speech/tts/status"), 401, "unauthorized");
    await expectProblem(await say({ text: "Hello." }, {}), 401, "unauthorized");
  });

  it("default to the browser: status says so and synthesis is refused", async () => {
    const { app, auth, say } = routeSetup(false);
    const s = await body(app.request("/v1/speech/tts/status", { headers: auth }), TtsStatusSchema);
    expect(s).toMatchObject({ provider: "browser", ready: false, engine: null, voice: "bm_george", speed: 1, languages: [] });
    expect(ttsSupportsLanguage(s, "en")).toBe(false);
    await expectProblem(await say({ text: "Hello." }), 503, "tts_unavailable");
  });

  it("validate the body and cap its size", async () => {
    const { say } = routeSetup(true);
    await expectProblem(await say({ text: "x".repeat(TTS_TEXT_MAX_CHARS + 1) }), 422, "validation_failed");
    await expectProblem(await say({ text: "   " }), 422, "validation_failed");
    await expectProblem(await say({ text: "Hi.", voice: "../etc" }), 422, "validation_failed");
    await expectProblem(await say({ text: "Hi.", speed: 5 }), 422, "validation_failed");
    await expectProblem(await say({ text: "Hi.", extra: true }), 422, "validation_failed");
    await expectProblem(await say("{not json"), 400, "bad_request");
    await expectProblem(await say(JSON.stringify({ text: "a".repeat(40_000) })), 413, "payload_too_large");
  });

  it("speak with Kokoro when enabled, and send Turkish back to the browser", async () => {
    const { app, auth, say } = routeSetup(true);
    const s = await body(app.request("/v1/speech/tts/status", { headers: auth }), TtsStatusSchema);
    expect(s).toMatchObject({ provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx" });
    expect(ttsSupportsLanguage(s, "en-GB")).toBe(true);
    expect(ttsSupportsLanguage(s, "tr")).toBe(false);
    const res = await say({ text: "At your service.", lang: "en" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(parseWav(new Uint8Array(await res.arrayBuffer())).sampleRate).toBe(24_000);
    const tr = await expectProblem(await say({ text: "Emredersiniz.", lang: "tr" }), 422, "tts_language_unsupported");
    expect(tr.detail).toContain("speechSynthesis");
  });

  it("are served to the CLI through the admin API", async () => {
    const t = tmpDir();
    const home = join(t.dir, "home");
    const { overrides, bin } = routeSetup(false);
    const config = new ConfigStore(home);
    config.init();
    config.update((c) => {
      c.speech.tts.provider = "kokoro-mlx";
      c.speech.tts.binaryPath = bin;
    });
    const daemon = await startDaemon({ home, port: 0, adapters: [quick], log: () => {}, speech: overrides });
    cleanups.push(async () => {
      await daemon.close();
      t.cleanup();
    });
    const secret = readFileSync(join(home, "admin.secret"), "utf8").trim();
    expect((await fetch(daemon.url + adminRoutes.ttsStatus)).status).toBe(403);
    const s = TtsStatusSchema.parse(await (await fetch(daemon.url + adminRoutes.ttsStatus, { headers: { [ADMIN_HEADER]: secret } })).json());
    expect(s.ready).toBe(true);
    const res = await fetch(daemon.url + adminRoutes.ttsSynthesize, { method: "POST", headers: { [ADMIN_HEADER]: secret, "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hello." }) });
    expect(res.status).toBe(200);
    expect(parseWav(new Uint8Array(await res.arrayBuffer())).durationMs).toBeGreaterThan(0);
  });
});

describe("setup helpers", () => {
  it("check Kokoro without changing config, then enable it", async () => {
    const { container, bin, overrides } = routeSetup(false);
    container.config.update((c) => (c.speech.tts.binaryPath = bin));
    const s = await checkKokoroTts(container.config, overrides);
    expect(s).toMatchObject({ provider: "kokoro-mlx", ready: true });
    expect(container.config.get().speech.tts.provider).toBe("browser");
    enableKokoroTts(container.config, { voice: "bm_lewis", speed: 0.9 });
    expect(container.config.get().speech.tts).toMatchObject({ provider: "kokoro-mlx", voice: "bm_lewis", speed: 0.9 });
  });
});
