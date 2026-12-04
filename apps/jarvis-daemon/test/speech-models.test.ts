import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ServiceError } from "../src/errors.js";
import { downloadUrl, ModelCatalog, SPEECH_CATALOG, type CatalogEntry } from "../src/speech/catalog.js";
import { ChecksumMismatchError, ModelStore, type Fetcher } from "../src/speech/model-store.js";
import { buildVocabularyPrompt, composePrompt } from "../src/speech/vocabulary.js";
import { encodeWav, parseWav } from "../src/speech/wav.js";
import { tmpDir } from "./helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

const PAYLOAD = Buffer.from("ggml fake model weights ".repeat(400));
const sha = (b: Buffer): string => createHash("sha256").update(b).digest("hex");

const entry = (over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id: "tiny",
  name: "Tiny test model",
  kind: "whisper",
  repository: "example/models",
  revision: "0123456789abcdef0123456789abcdef01234567",
  filename: "ggml-tiny.bin",
  bytes: PAYLOAD.length,
  sha256: sha(PAYLOAD),
  license: "MIT",
  languages: ["en"],
  multilingual: false,
  ...over,
});

/** In-memory fetch: serves `data`, honoring Range. Records every request. No network. */
function fakeFetch(data: Buffer, opts: { ignoreRange?: boolean } = {}): Fetcher & { calls: Array<{ url: string; range?: string }> } {
  const calls: Array<{ url: string; range?: string }> = [];
  const fn = async (url: string, init: { headers: Record<string, string> }): Promise<Response> => {
    const range = init.headers.Range;
    calls.push({ url, range });
    const from = range && !opts.ignoreRange ? Number(/bytes=(\d+)-/.exec(range)?.[1] ?? 0) : 0;
    return new Response(new Uint8Array(data.subarray(from)), { status: from > 0 ? 206 : 200 });
  };
  return Object.assign(fn, { calls });
}

function setup(e: CatalogEntry, fetcher: Fetcher) {
  const t = tmpDir("jarvis-models-");
  cleanups.push(t.cleanup);
  const store = new ModelStore(join(t.dir, "models"), new ModelCatalog([e]), fetcher);
  return { store, final: join(t.dir, "models", e.filename), partial: join(t.dir, "models", `${e.filename}.partial`) };
}

describe("ModelStore download + verification", () => {
  it("downloads from the pinned revision URL, verifies sha256 and promotes atomically", async () => {
    const e = entry();
    const f = fakeFetch(PAYLOAD);
    const { store, final, partial } = setup(e, f);
    expect(store.isVerified("tiny")).toBe(false);
    expect(await store.download("tiny")).toBe(final);
    expect(f.calls[0]?.url).toBe(`https://huggingface.co/example/models/resolve/${e.revision}/ggml-tiny.bin`);
    expect(readFileSync(final)).toEqual(PAYLOAD);
    expect(existsSync(partial)).toBe(false);
    expect(store.isVerified("tiny")).toBe(true);
    expect(store.verifiedPath("tiny")).toBe(final);
    expect(store.progress("tiny")).toMatchObject({ state: "done", receivedBytes: PAYLOAD.length, totalBytes: PAYLOAD.length });
  });

  it("rejects a hash mismatch: no model file, partial removed, not verified", async () => {
    const tampered = Buffer.from(PAYLOAD);
    tampered[10] = 0x21;
    const { store, final, partial } = setup(entry(), fakeFetch(tampered));
    await expect(store.download("tiny")).rejects.toBeInstanceOf(ChecksumMismatchError);
    expect(existsSync(final)).toBe(false);
    expect(existsSync(partial)).toBe(false);
    expect(store.isVerified("tiny")).toBe(false);
    expect(store.progress("tiny")).toMatchObject({ state: "failed", error: expect.stringContaining("sha256 mismatch") });
  });

  it("rejects a size mismatch", async () => {
    const { store } = setup(entry(), fakeFetch(PAYLOAD.subarray(0, 100)));
    await expect(store.download("tiny")).rejects.toThrow(/expected \d+ bytes, got 100/);
  });

  it("resumes a partial download with a Range request", async () => {
    const f = fakeFetch(PAYLOAD);
    const { store, partial, final } = setup(entry(), f);
    const half = Math.floor(PAYLOAD.length / 2);
    mkdirSync(join(partial, ".."), { recursive: true });
    writeFileSync(partial, PAYLOAD.subarray(0, half));
    await store.download("tiny");
    expect(f.calls[0]?.range).toBe(`bytes=${half}-`);
    expect(readFileSync(final)).toEqual(PAYLOAD);
  });

  it("restarts from zero when the server ignores Range", async () => {
    const f = fakeFetch(PAYLOAD, { ignoreRange: true });
    const { store, partial, final } = setup(entry(), f);
    mkdirSync(join(partial, ".."), { recursive: true });
    writeFileSync(partial, PAYLOAD.subarray(0, 50));
    await store.download("tiny");
    expect(readFileSync(final)).toEqual(PAYLOAD);
  });

  it("verifies a hand-copied file once, then trusts the receipt", async () => {
    const f = fakeFetch(PAYLOAD);
    const { store, final } = setup(entry(), f);
    mkdirSync(join(final, ".."), { recursive: true });
    writeFileSync(final, PAYLOAD);
    expect(store.isVerified("tiny")).toBe(false);
    await store.download("tiny");
    expect(f.calls).toHaveLength(0);
    expect(store.isVerified("tiny")).toBe(true);
  });

  it("never verifies or downloads an entry without a pinned hash", async () => {
    const f = fakeFetch(PAYLOAD);
    const { store, final } = setup(entry({ sha256: null }), f);
    mkdirSync(join(final, ".."), { recursive: true });
    writeFileSync(final, PAYLOAD);
    expect(store.isVerified("tiny")).toBe(false);
    await expect(store.download("tiny")).rejects.toMatchObject({ status: 409 });
    expect(f.calls).toHaveLength(0);
  });

  it("joins a download already in flight and 404s unknown ids", async () => {
    const f = fakeFetch(PAYLOAD);
    const { store } = setup(entry(), f);
    await Promise.all([store.download("tiny"), store.download("tiny")]);
    expect(f.calls).toHaveLength(1);
    expect(() => store.download("nope")).toThrow(ServiceError);
  });
});

describe("pinned catalog", () => {
  it("pins every entry to a commit, a size and a real sha256", () => {
    for (const e of SPEECH_CATALOG) {
      expect(e.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(e.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(e.bytes).toBeGreaterThan(0);
      expect(downloadUrl(e)).toBe(`https://huggingface.co/${e.repository}/resolve/${e.revision}/${e.filename}`);
    }
    const ids = SPEECH_CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(["large-v3-turbo-q5_0", "silero-v5.1.2"]));
    expect(SPEECH_CATALOG.find((e) => e.id === "large-v3-turbo-q5_0")?.languages).toEqual(["tr", "en"]);
  });
});

describe("vocabulary prompt", () => {
  it("dedupes, keeps user terms first and stops at a term boundary", () => {
    const p = buildVocabularyPrompt({ terms: ["Kubernetes", "jarvis"], workspaces: ["My App", "my app"], projects: ["Acme  Portal"], agents: ["Claude Code", "Codex"] });
    expect(p).toBe("Kubernetes, jarvis, My App, Acme Portal, Claude Code, Codex");
    expect(buildVocabularyPrompt({ terms: ["alpha", "beta", "gamma"], workspaces: [], projects: [], agents: [] }, 12)).toBe("alpha, beta");
    expect(composePrompt("Jarvis", " talk about the deploy ")).toBe("Jarvis. talk about the deploy");
    expect(composePrompt("", undefined)).toBeUndefined();
  });
});

describe("WAV parsing", () => {
  it("reads duration from the header and rejects non-WAV bodies", () => {
    expect(parseWav(encodeWav(new Int16Array(8000)))).toMatchObject({ sampleRate: 16_000, channels: 1, durationMs: 500 });
    expect(() => parseWav(new TextEncoder().encode("not a wav file at all"))).toThrow(expect.objectContaining({ status: 415 }));
  });
});
