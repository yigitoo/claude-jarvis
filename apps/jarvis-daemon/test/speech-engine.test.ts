import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ServiceError } from "../src/errors.js";
import { findWhisperServer } from "../src/speech/binary.js";
import { inferenceLanguage, inferenceText, whisperLanguageCode, whisperRequestLanguage, WhisperServerEngine, type InferenceJson, type WhisperServerOptions } from "../src/speech/whisper-server-engine.js";
import { fakeWhisperServer, silenceWav, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0).reverse()) await c();
});

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until(pred: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!pred()) {
    if (Date.now() > deadline) throw new Error("condition not met in time");
    await new Promise((r) => setTimeout(r, 20));
  }
}

function setup(over: Partial<WhisperServerOptions> = {}, env: Record<string, string> = {}) {
  const t = tmpDir("jarvis-speech-");
  const bin = fakeWhisperServer(t.dir);
  const model = join(t.dir, "ggml-test.bin");
  const vad = join(t.dir, "ggml-silero.bin");
  writeFileSync(model, "model");
  writeFileSync(vad, "vad");
  const log = join(t.dir, "spawns.jsonl");
  const engine = new WhisperServerEngine({
    binary: () => bin,
    model: () => ({ id: "test", path: model }),
    vadModel: () => vad,
    idleMs: () => 60_000,
    env: { ...process.env, FAKE_WHISPER_LOG: log, ...env },
    backoffMinMs: 10,
    backoffMaxMs: 50,
    ...over,
  });
  cleanups.push(() => t.cleanup());
  cleanups.push(() => engine.dispose());
  const spawns = (): Array<{ pid: number; args: string[] }> => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { pid: number; args: string[] }) : []);
  return { engine, bin, model, vad, spawns, dir: t.dir };
}

describe("WhisperServerEngine lifecycle", () => {
  it("spawns lazily on the first request with loopback, model and VAD flags", async () => {
    const { engine, model, vad, spawns } = setup();
    expect((await engine.status()).state).toBe("stopped");
    expect(engine.pid).toBeNull();
    expect(spawns()).toHaveLength(0);

    const r = await engine.transcribe(silenceWav(), { language: "tr", prompt: "Jarvis, Proj" });
    expect(r.text).toBe("fake transcript|lang=tr|prompt=Jarvis, Proj|nlp=true|wav=true");
    expect(r.language).toBe("tr"); // the requested language, not a detection pass
    expect((await engine.status()).state).toBe("ready");

    const [first] = spawns();
    expect(first?.args).toEqual(expect.arrayContaining(["--host", "127.0.0.1", "-m", model, "--vad", "--vad-model", vad, "--vad-threshold", "0.4", "--vad-min-speech-duration-ms", "160"]));
  });

  it("keeps one warm child across requests", async () => {
    const { engine, spawns } = setup();
    await engine.transcribe(silenceWav(), {});
    const pid = engine.pid;
    await engine.transcribe(silenceWav(), {});
    await Promise.all([engine.transcribe(silenceWav(), {}), engine.transcribe(silenceWav(), {})]);
    expect(engine.pid).toBe(pid);
    expect(spawns()).toHaveLength(1);
  });

  it("runs without --vad when no VAD model is available", async () => {
    const { engine, spawns } = setup({ vadModel: () => null });
    await engine.transcribe(silenceWav(), {});
    expect(spawns()[0]?.args).not.toContain("--vad");
  });

  it("stops the child after the idle timeout and respawns on the next request", async () => {
    const { engine, spawns } = setup({ idleMs: () => 150 });
    await engine.transcribe(silenceWav(), {});
    const pid = engine.pid as number;
    expect(alive(pid)).toBe(true);
    await until(() => !alive(pid));
    expect((await engine.status()).state).toBe("stopped");

    await engine.transcribe(silenceWav(), {});
    expect(engine.pid).not.toBe(pid);
    expect(spawns()).toHaveLength(2);
  });

  it("restarts after the child crashes", async () => {
    const { engine, spawns } = setup();
    await engine.transcribe(silenceWav(), {});
    const pid = engine.pid as number;
    process.kill(pid, "SIGKILL");
    await until(() => engine.pid === null);
    const st = await engine.status();
    expect(st.state).toBe("failed");
    expect(st.detail).toContain("SIGKILL");

    const r = await engine.transcribe(silenceWav(), {});
    expect(r.text).toContain("fake transcript");
    expect(spawns()).toHaveLength(2);
    expect((await engine.status()).state).toBe("ready");
  });

  it("reports a start crash with the child's output and backs off before retrying", async () => {
    const { engine, spawns } = setup({ backoffMinMs: 300, backoffMaxMs: 300 }, { FAKE_WHISPER_CRASH: "1" });
    const err = await engine.transcribe(silenceWav(), {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ServiceError);
    expect((err as ServiceError).code).toBe("speech_failed");
    expect((err as ServiceError).message).toContain("fake: failed to load model");
    expect((await engine.status()).state).toBe("failed");

    const started = Date.now();
    await engine.transcribe(silenceWav(), {}).catch(() => undefined);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    expect(spawns()).toHaveLength(2);
  });

  it("waits while the model loads (/health 503)", async () => {
    const { engine } = setup({}, { FAKE_WHISPER_LOAD_MS: "400" });
    const r = await engine.transcribe(silenceWav(), {});
    expect(r.text).toContain("fake transcript");
  });

  it("dispose() kills the child", async () => {
    const { engine } = setup();
    await engine.transcribe(silenceWav(), {});
    const pid = engine.pid as number;
    await engine.dispose();
    expect(alive(pid)).toBe(false);
    expect(engine.pid).toBeNull();
  });

  it("says what to install when the binary is missing", async () => {
    const { engine } = setup({ binary: () => null });
    expect(await engine.status()).toMatchObject({ available: false, state: "stopped" });
    expect((await engine.status()).detail).toContain("brew install whisper-cpp");
    await expect(engine.transcribe(silenceWav(), {})).rejects.toMatchObject({ status: 503, code: "speech_unavailable" });
  });

  it("says how to download when the model is missing", async () => {
    const { engine } = setup({ model: () => ({ id: "large-v3-turbo-q5_0", path: null }) });
    await expect(engine.transcribe(silenceWav(), {})).rejects.toMatchObject({ status: 503, code: "speech_model_missing", message: expect.stringContaining("jarvis speech download large-v3-turbo-q5_0") });
  });
});

describe("findWhisperServer", () => {
  it("prefers config, then PATH, then extra dirs, under both names", () => {
    const t = tmpDir();
    cleanups.push(() => t.cleanup());
    const bin = fakeWhisperServer(t.dir);
    expect(findWhisperServer({ configured: bin, env: { PATH: "" }, extraDirs: [] })).toBe(bin);
    expect(findWhisperServer({ configured: join(t.dir, "nope"), env: { PATH: t.dir }, extraDirs: [] })).toBeNull();
    expect(findWhisperServer({ configured: null, env: { PATH: t.dir }, extraDirs: [] })).toBe(bin);
    expect(findWhisperServer({ configured: null, env: { PATH: "" }, extraDirs: [t.dir] })).toBe(bin);
    expect(findWhisperServer({ configured: null, env: { PATH: "" }, extraDirs: [] })).toBeNull();
  });
});

/**
 * verbose_json recorded from a real whisper-server (whisper.cpp v1.9.6, ggml-small-q5_1, Silero VAD
 * v5.1.2) on 2026-12-04; the clips are espeak-ng speech. See docs/jarvis/speech-real-run-2026-12-04.md.
 */
const recorded = (name: string): InferenceJson => JSON.parse(readFileSync(new URL(`./fixtures/recorded/${name}`, import.meta.url), "utf8")) as InferenceJson;

describe("whisper-server verbose_json (recorded from a real run)", () => {
  it("reports the requested language, not the detection pass's top guess", () => {
    const tr = recorded("whisper-server-tr-language-tr.json");
    // The real server decoded in Turkish but its separate detection pass ranked Hungarian first.
    expect(tr.language).toBe("turkish");
    const top = Object.entries(tr.language_probabilities ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
    expect(top).toBe("hu");
    expect(inferenceLanguage(tr, "tr")).toBe("tr");
  });

  it("maps the decoded language name to a code for auto, including names outside the old short list", () => {
    expect(inferenceLanguage(recorded("whisper-server-tr-language-auto.json"), "auto")).toBe("hu");
    expect(inferenceLanguage(recorded("whisper-server-jfk-no-language-probabilities.json"), undefined)).toBe("en");
    expect(whisperLanguageCode("haitian creole")).toBe("ht");
    expect(whisperLanguageCode("cantonese")).toBe("yue");
    expect(whisperLanguageCode("unknown")).toBeNull();
    expect(inferenceLanguage({ language_probabilities: { en: 0.2, tr: 0.7 } }, "auto")).toBe("tr");
  });

  it("joins segments without the newlines whisper-server puts after each one", () => {
    const tr = recorded("whisper-server-tr-language-tr.json");
    expect(tr.text).toContain("\n");
    expect(inferenceText(tr)).toBe("Merhaba, bug\u00fcn hava \u00e7ok g\u00fczel. L\u00fctfen projeyi a\u00e7 ve tezledi \u00e7al\u0131\u015ft\u0131r.");
    // A segment boundary inside a word ("l\u00e9\ngy") must not become "l\u00e9 gy".
    expect(inferenceText(recorded("whisper-server-tr-language-auto.json"))).toContain("l\u00e9gy a l\u0151sd\u00f6r.");
    expect(inferenceText(recorded("whisper-server-jfk-no-language-probabilities.json"))).toBe(
      "And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country.",
    );
  });

  it("sends whisper-server the primary language subtag, which is all it understands", async () => {
    expect(whisperRequestLanguage("en-US")).toBe("en");
    expect(whisperRequestLanguage("TR")).toBe("tr");
    expect(whisperRequestLanguage("auto")).toBe("auto");
    expect(whisperRequestLanguage(undefined)).toBeUndefined();
    const { engine } = setup();
    const r = await engine.transcribe(silenceWav(), { language: "en-US" });
    expect(r.text).toContain("lang=en|");
    expect(r.language).toBe("en");
  });

  it("asks whisper-server to skip the language-probability pass", async () => {
    const { engine } = setup();
    expect((await engine.transcribe(silenceWav(), { language: "auto" })).text).toContain("nlp=true");
  });
});
