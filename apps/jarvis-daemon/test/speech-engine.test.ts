import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ServiceError } from "../src/errors.js";
import { findWhisperServer } from "../src/speech/binary.js";
import { WhisperServerEngine, type WhisperServerOptions } from "../src/speech/whisper-server-engine.js";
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
    expect(r.text).toBe("fake transcript|lang=tr|prompt=Jarvis, Proj|wav=true");
    expect(r.language).toBe("en"); // argmax of language_probabilities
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
