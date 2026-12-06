import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { SpeechEngineStatus } from "@superskill/protocol";
import { SpeechStatusSchema } from "@superskill/protocol";
import { ConfigStore } from "../src/config/config.js";
import { ConfigSchema } from "../src/config/schema.js";
import { findTranscribeCli, TRANSCRIBE_CLI_ENV } from "../src/speech/binary.js";
import { DEFAULT_PARAKEET_MODEL_ID, ModelCatalog, SPEECH_CATALOG, type CatalogEntry } from "../src/speech/catalog.js";
import { createSpeechService } from "../src/speech/create.js";
import { ModelStore } from "../src/speech/model-store.js";
import { HexEngine } from "../src/speech/providers/hex.js";
import { ParakeetEngine, parseTranscribeCliOutput, primaryLanguage, supportsLanguage, transcribeCliArgs, type ParakeetEngineOptions } from "../src/speech/providers/parakeet.js";
import { SpeechService, type SpeechConfig } from "../src/speech/speech-service.js";
import type { EngineTranscript, SpeechEngine, TranscribeOptions } from "../src/speech/types.js";
import { encodeWav } from "../src/speech/wav.js";
import { silenceWav, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

/**
 * transcribe-cli stdout for one offline file, assembled from the printf format strings in
 * anomalyco/transcribe.cpp @ 5700f127e38dd53c4735ea23ef743b4b538eacd4: examples/cli/main.cpp
 * (run_file: audio/model header) and examples/cli/asr.cpp (run_asr_file: max audio, run, text,
 * realtime). Reconstructed from source, NOT recorded from a real run; the backend, name,
 * license and timing values are illustrative.
 */
const SOURCE_FORMAT_STDOUT = [
  "audio: /tmp/jarvis-parakeet-abc/audio.wav",
  "  samples:    176000",
  "  duration:   11.000 s",
  "  sample rate 16000 Hz mono float32",
  "model: /models/parakeet-unified-en-0.6b-Q8_0.gguf -> ok",
  "  backend:    metal",
  "  name:       parakeet-unified-en-0.6b",
  "  license:    nvidia-open-model-license",
  "  max audio:  unbounded (whole clip in one pass)",
  "run: ok",
  "text: And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country.",
  "  realtime:   187x (59.0 ms for 11.0 s)",
  "",
].join("\n");

function fakeTranscribeCli(dir: string): string {
  const target = join(dir, "transcribe-cli");
  copyFileSync(fileURLToPath(new URL("./fixtures/fake-transcribe-cli.mjs", import.meta.url)), target);
  chmodSync(target, 0o755);
  return target;
}

class StubWhisper implements SpeechEngine {
  readonly id = "whisper-server" as const;
  calls: TranscribeOptions[] = [];
  async status(): Promise<SpeechEngineStatus> {
    return { id: this.id, available: true, state: "ready" };
  }
  async transcribe(_wav: Uint8Array, o: TranscribeOptions): Promise<EngineTranscript> {
    this.calls.push(o);
    return { text: "from whisper", language: o.language ?? null };
  }
  async dispose(): Promise<void> {}
}

interface SetupOptions {
  provider?: "whisper" | "parakeet" | "hex";
  language?: string;
  binary?: boolean;
  model?: boolean;
  env?: Record<string, string>;
  timeoutMs?: number;
}

function setup(o: SetupOptions = {}) {
  const t = tmpDir("jarvis-parakeet-test-");
  cleanups.push(t.cleanup);
  const bin = fakeTranscribeCli(t.dir);
  const modelPath = join(t.dir, "parakeet-unified-en-0.6b-Q8_0.gguf");
  writeFileSync(modelPath, "gguf");
  const log = join(t.dir, "runs.jsonl");
  const cfg: SpeechConfig = ConfigSchema.parse({ speech: { provider: o.provider ?? "parakeet", language: o.language ?? "auto" } }).speech;
  const opts: ParakeetEngineOptions = {
    enabled: () => cfg.provider === "parakeet",
    binary: () => (o.binary === false ? null : bin),
    model: () => ({ id: DEFAULT_PARAKEET_MODEL_ID, path: o.model === false ? null : modelPath, languages: ["en"] }),
    env: { ...process.env, FAKE_TRANSCRIBE_LOG: log, ...o.env },
    timeoutMs: o.timeoutMs,
  };
  const parakeet = new ParakeetEngine(opts);
  const whisper = new StubWhisper();
  const service = new SpeechService({
    config: () => cfg,
    store: new ModelStore(join(t.dir, "models"), new ModelCatalog([])),
    whisper,
    hex: new HexEngine({ enabled: () => false, model: () => "x", discoveryPath: () => join(t.dir, "none.json") }),
    parakeet,
    vocabulary: () => ({ terms: ["Jarvis"], workspaces: [], projects: [], agents: [] }),
  });
  const runs = (): Array<{ args: string[]; wav: boolean }> => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { args: string[]; wav: boolean }) : []);
  return { service, parakeet, whisper, runs, bin, modelPath, dir: t.dir };
}

describe("transcribe-cli output parsing", () => {
  it("reads the status and transcript from stdout in transcribe.cpp's source format", () => {
    expect(parseTranscribeCliOutput(SOURCE_FORMAT_STDOUT)).toEqual({
      status: "ok",
      text: "And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country.",
    });
  });

  it("maps the (empty) marker to an empty transcript and reports failed runs", () => {
    expect(parseTranscribeCliOutput("run: ok\ntext: (empty)\n")).toEqual({ status: "ok", text: "" });
    expect(parseTranscribeCliOutput("model: m.gguf -> ok\nrun: sample rate mismatch\n")).toEqual({ status: "sample rate mismatch", text: null });
    expect(parseTranscribeCliOutput("")).toEqual({ status: null, text: null });
  });

  // Recorded stdout of a real transcribe-cli (anomalyco/transcribe.cpp @ 5700f127, CPU build,
  // parakeet-unified-en-0.6b-Q4_K_M.gguf) run with exactly transcribeCliArgs("...", "en", ...);
  // see docs/jarvis/speech-real-run-2026-12-04.md.
  it("parses the recorded stdout of a real transcribe-cli run", () => {
    const recorded = (name: string): string => readFileSync(new URL(`./fixtures/recorded/${name}`, import.meta.url), "utf8");
    expect(parseTranscribeCliOutput(recorded("transcribe-cli-jfk.stdout.txt"))).toEqual({
      status: "ok",
      text: "And so, my fellow Americans, ask not what your country can do for you. Ask what you can do for your country.",
    });
    expect(parseTranscribeCliOutput(recorded("transcribe-cli-silence.stdout.txt"))).toEqual({ status: "ok", text: "" });
  });

  it("builds quiet, plain-text argv with the language hint and an output file", () => {
    expect(transcribeCliArgs("/m.gguf", "en", "/t/a.wav", "/t/o.txt")).toEqual(["-q", "-m", "/m.gguf", "-l", "en", "--timestamps", "none", "-o", "/t/o.txt", "/t/a.wav"]);
  });
});

describe("Parakeet language routing", () => {
  it("accepts only the model's languages, never auto", () => {
    expect(primaryLanguage("en-US")).toBe("en");
    expect(primaryLanguage("auto")).toBeNull();
    expect(supportsLanguage(["en"], "en")).toBe(true);
    expect(supportsLanguage(["en"], "EN-gb")).toBe(true);
    expect(supportsLanguage(["en"], "tr")).toBe(false);
    expect(supportsLanguage(["en"], "auto")).toBe(false);
    expect(supportsLanguage(["en"], undefined)).toBe(false);
  });

  it("sends English to Parakeet and Turkish or auto to whisper-server", async () => {
    const { service, whisper, runs } = setup();
    const en = await service.transcribe(silenceWav(), { language: "en" });
    expect(en).toEqual({ text: "fake parakeet|lang=en|wav=true", language: "en", durationMs: 1000, engine: "parakeet" });

    const tr = await service.transcribe(silenceWav(), { language: "tr" });
    expect(tr.engine).toBe("whisper-server");
    const auto = await service.transcribe(silenceWav(), {});
    expect(auto.engine).toBe("whisper-server");

    expect(runs()).toHaveLength(1);
    expect(whisper.calls.map((c) => c.language)).toEqual(["tr", "auto"]);
  });

  it("decodes a misdetected language (Turkish heard as Icelandic) again as Turkish", async () => {
    const { service, whisper } = setup();
    whisper.transcribe = async (_wav, o) => {
      whisper.calls.push(o);
      return { text: o.language === "tr" ? "projelerim ne durumda" : "Oliver, Jólar", language: o.language === "tr" ? "tr" : "is" };
    };
    const r = await service.transcribe(silenceWav(), {});
    expect(r).toMatchObject({ text: "projelerim ne durumda", language: "tr" });
    expect(whisper.calls.map((c) => c.language)).toEqual(["auto", "tr"]);
  });

  it("uses speech.language when the request names none", async () => {
    const { service } = setup({ language: "en" });
    expect((await service.transcribe(silenceWav(), {})).engine).toBe("parakeet");
    expect((await service.transcribe(silenceWav(), { language: "tr" })).engine).toBe("whisper-server");
  });

  it("passes the WAV and the model to transcribe-cli and cleans up the temp audio", async () => {
    const { service, runs, modelPath } = setup();
    await service.transcribe(silenceWav(), { language: "en-US" });
    const [run] = runs();
    expect(run?.wav).toBe(true);
    expect(run?.args.slice(0, 8)).toEqual(["-q", "-m", modelPath, "-l", "en", "--timestamps", "none", "-o"]);
    const wavPath = run!.args[run!.args.length - 1]!;
    expect(existsSync(wavPath)).toBe(false);
  });

  it("falls back to the stdout text line when the CLI writes no -o file", async () => {
    const { service } = setup({ env: { FAKE_TRANSCRIBE_NO_OUT: "1" } });
    expect((await service.transcribe(silenceWav(), { language: "en" })).text).toBe("fake parakeet|lang=en|wav=true");
  });

  it("leaves non-16 kHz audio to whisper-server (transcribe.cpp does not resample)", async () => {
    const { service, runs } = setup();
    const r = await service.transcribe(encodeWav(new Int16Array(44_100), 44_100), { language: "en" });
    expect(r.engine).toBe("whisper-server");
    expect(runs()).toHaveLength(0);
  });
});

describe("Parakeet engine selection and fallback", () => {
  it("is opt-in: provider whisper never runs transcribe-cli", async () => {
    const { service, runs } = setup({ provider: "whisper" });
    expect((await service.transcribe(silenceWav(), { language: "en" })).engine).toBe("whisper-server");
    expect(runs()).toHaveLength(0);
    const s = await service.status();
    expect(s.engines.map((e) => e.id)).toEqual(["whisper-server"]);
  });

  it("lists Parakeet first and reports it as the serving engine when ready", async () => {
    const { service } = setup();
    const s = SpeechStatusSchema.parse(await service.status());
    expect(s.engines.map((e) => e.id)).toEqual(["parakeet", "whisper-server"]);
    expect(s.engine).toBe("parakeet");
    expect(s.engines[0]?.detail).toContain("en only");
  });

  it("falls back to whisper-server when transcribe-cli is missing, with the reason in status", async () => {
    const { service, parakeet, whisper } = setup({ binary: false });
    expect((await service.transcribe(silenceWav(), { language: "en" })).engine).toBe("whisper-server");
    expect(whisper.calls).toHaveLength(1);
    expect(await parakeet.status()).toMatchObject({ available: false, state: "unavailable", detail: expect.stringContaining("transcribe-cli not found") });
    expect((await service.status()).engine).toBe("whisper-server");
  });

  it("falls back to whisper-server when the model is not downloaded", async () => {
    const { service, parakeet } = setup({ model: false });
    expect((await service.transcribe(silenceWav(), { language: "en" })).engine).toBe("whisper-server");
    expect(await parakeet.status()).toMatchObject({ available: false, detail: expect.stringContaining(`jarvis speech download ${DEFAULT_PARAKEET_MODEL_ID}`) });
  });

  it("reports disabled when another provider is selected", async () => {
    const { parakeet } = setup({ provider: "hex" });
    expect(await parakeet.status()).toMatchObject({ available: false, state: "disabled" });
  });

  it("does not hide a failed run behind the fallback", async () => {
    const { service, whisper } = setup({ env: { FAKE_TRANSCRIBE_FAIL: "1" } });
    await expect(service.transcribe(silenceWav(), { language: "en" })).rejects.toMatchObject({ code: "speech_failed", message: expect.stringContaining("sample rate mismatch") });
    expect(whisper.calls).toHaveLength(0);
  });

  it("kills a run that exceeds the timeout", async () => {
    const { service } = setup({ env: { FAKE_TRANSCRIBE_SLEEP_MS: "5000" }, timeoutMs: 200 });
    await expect(service.transcribe(silenceWav(), { language: "en" })).rejects.toMatchObject({ code: "speech_failed", message: expect.stringContaining("timed out") });
  });
});

describe("transcribe-cli discovery", () => {
  it("prefers config, then $JARVIS_TRANSCRIBE_CLI, then PATH", () => {
    const t = tmpDir("jarvis-tcli-");
    cleanups.push(t.cleanup);
    const bin = fakeTranscribeCli(t.dir);
    expect(findTranscribeCli({ configured: bin, env: {}, extraDirs: [] })).toBe(bin);
    expect(findTranscribeCli({ configured: join(t.dir, "nope"), env: { PATH: t.dir }, extraDirs: [] })).toBeNull();
    expect(findTranscribeCli({ configured: null, env: { [TRANSCRIBE_CLI_ENV]: bin }, extraDirs: [] })).toBe(bin);
    expect(findTranscribeCli({ configured: null, env: { [TRANSCRIBE_CLI_ENV]: join(t.dir, "nope"), PATH: t.dir }, extraDirs: [] })).toBeNull();
    expect(findTranscribeCli({ configured: null, env: { PATH: t.dir }, extraDirs: [] })).toBe(bin);
    expect(findTranscribeCli({ configured: null, env: { PATH: "" }, extraDirs: [t.dir] })).toBe(bin);
    expect(findTranscribeCli({ configured: null, env: { PATH: "" }, extraDirs: [] })).toBeNull();
  });
});

describe("Parakeet catalog and config", () => {
  it("pins the parakeet-unified-en GGUFs with sha256 from the Hugging Face API", () => {
    const parakeet = SPEECH_CATALOG.filter((e) => e.kind === "parakeet");
    expect(parakeet.map((e) => e.id)).toEqual(["parakeet-unified-en-q8_0", "parakeet-unified-en-q4_k_m"]);
    for (const e of parakeet) {
      expect(e.repository).toBe("handy-computer/parakeet-unified-en-0.6b-gguf");
      expect(e.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(e.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(e.filename).toMatch(/^parakeet-unified-en-0\.6b-[A-Z0-9_]+\.gguf$/);
      expect(e.languages).toEqual(["en"]);
      expect(e.multilingual).toBe(false);
      expect(e.license).toBe("NVIDIA Open Model License");
    }
  });

  it("keeps old configs valid: provider defaults to whisper, parakeet to the Q8_0 model", () => {
    const speech = ConfigSchema.parse({ speech: { hex: { enabled: true } } }).speech;
    expect(speech.provider).toBe("whisper");
    expect(speech.parakeet).toEqual({ model: DEFAULT_PARAKEET_MODEL_ID, binaryPath: null });
    expect(() => ConfigSchema.parse({ speech: { provider: "deepgram" } })).toThrow();
  });

  it("wires a verified model and a discovered binary through createSpeechService", async () => {
    const t = tmpDir("jarvis-parakeet-home-");
    cleanups.push(t.cleanup);
    const bin = fakeTranscribeCli(t.dir);
    const payload = Buffer.from("gguf parakeet test weights ".repeat(64));
    const entry: CatalogEntry = {
      id: "parakeet-test",
      name: "Parakeet test",
      kind: "parakeet",
      repository: "example/parakeet",
      revision: "0123456789abcdef0123456789abcdef01234567",
      filename: "parakeet-test.gguf",
      bytes: payload.length,
      sha256: createHash("sha256").update(payload).digest("hex"),
      license: "NVIDIA Open Model License",
      languages: ["en"],
      multilingual: false,
    };
    const catalog = new ModelCatalog([entry]);
    const fetcher = async (): Promise<Response> => new Response(new Uint8Array(payload), { status: 200 });
    const config = new ConfigStore(join(t.dir, "home"));
    config.init();
    config.update((c) => {
      c.speech.provider = "parakeet";
      c.speech.parakeet.model = "parakeet-test";
    });
    const service = createSpeechService(config, () => ({ terms: [], workspaces: [], projects: [], agents: [] }), { catalog, fetcher, lookupEnv: { PATH: t.dir }, binaryDirs: [] });
    cleanups.push(() => service.dispose());

    const before = await service.status();
    expect(before.models.find((m) => m.id === "parakeet-test")).toMatchObject({ kind: "parakeet", selected: true, verified: false });
    expect(before.engines.find((e) => e.id === "parakeet")?.available).toBe(false);

    await new ModelStore(config.paths.modelsDir, catalog, fetcher).download("parakeet-test");
    const after = await service.status();
    expect(after.engines.find((e) => e.id === "parakeet")).toMatchObject({ available: true, detail: expect.stringContaining(bin) });
    const r = await service.transcribe(silenceWav(), { language: "en" });
    expect(r.engine).toBe("parakeet");
  });
});
