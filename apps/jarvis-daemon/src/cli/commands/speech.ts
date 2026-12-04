import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  splitSpeechSentences,
  SpeechStatusSchema,
  TranscriptionQuerySchema,
  TranscriptionResultSchema,
  TtsRequestSchema,
  TtsStatusSchema,
  type SpeechModel,
  type SpeechStatus,
  type TranscriptionQuery,
  type TranscriptionResult,
  type TtsRequest,
  type TtsStatus,
} from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminRoutes, adminSpeechDownloadPath } from "../../admin/contract.js";
import { builtinAdapters } from "../../agents/index.js";
import { AgentRegistry } from "../../agents/registry.js";
import { BrainStore } from "../../brain/brain-store.js";
import type { ConfigStore } from "../../config/config.js";
import { SPEECH_INFERENCE_TIMEOUT_MS, SPEECH_READY_TIMEOUT_MS, TTS_REQUEST_TIMEOUT_MS } from "../../constants.js";
import { runProcess } from "../../speech/process.js";
import { concatWav } from "../../speech/wav.js";
import { createSpeechService, createTtsService, daemonVocabulary } from "../../speech/create.js";
import type { SpeechService } from "../../speech/speech-service.js";
import { requireArg, table, UsageError, type CliIO, type CommandHandler } from "../io.js";

const USAGE =
  'usage: jarvis speech status | download [model...] (e.g. parakeet-unified-en-q8_0) | test <file.wav> [--language tr|en|auto] [--prompt TEXT] | say "text" [--voice bm_george] [--speed 1] [--lang en] [--out file.wav]';
const POLL_MS = 1000;
const MB = 1024 * 1024;

/** The same operations, served by the running daemon (warm engines) or in this process. */
interface SpeechBackend {
  status(): Promise<SpeechStatus>;
  startDownload(id: string): Promise<void>;
  transcribe(wav: Uint8Array, q: TranscriptionQuery): Promise<TranscriptionResult>;
  ttsStatus(): Promise<TtsStatus>;
  synthesize(req: TtsRequest): Promise<Uint8Array>;
  close(): Promise<void>;
}

function daemonBackend(admin: AdminClient): SpeechBackend {
  return {
    status: () => admin.request("GET", adminRoutes.speechStatus, SpeechStatusSchema),
    startDownload: async (id) => void (await admin.request("POST", adminSpeechDownloadPath(id), null)),
    transcribe: (wav, q) => {
      const qs = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string"));
      const path = `${adminRoutes.speechTranscribe}${qs.size ? `?${qs}` : ""}`;
      return admin.request("POST", path, TranscriptionResultSchema, { body: wav, contentType: "audio/wav", timeoutMs: SPEECH_READY_TIMEOUT_MS + SPEECH_INFERENCE_TIMEOUT_MS });
    },
    ttsStatus: () => admin.request("GET", adminRoutes.ttsStatus, TtsStatusSchema),
    synthesize: (req) => admin.requestBytes("POST", adminRoutes.ttsSynthesize, req, SPEECH_READY_TIMEOUT_MS + TTS_REQUEST_TIMEOUT_MS),
    close: async () => undefined,
  };
}

function localBackend(config: ConfigStore): SpeechBackend {
  const agents = new AgentRegistry(builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  const service: SpeechService = createSpeechService(config, daemonVocabulary(config, new BrainStore(config.paths.brainDir), agents));
  const tts = createTtsService(config);
  return {
    status: () => service.status(),
    startDownload: async (id) => void service.startDownload(id),
    transcribe: (wav, q) => service.transcribe(wav, q),
    ttsStatus: () => tts.status(),
    synthesize: (req) => tts.synthesize(req),
    close: async () => void (await Promise.all([service.dispose(), tts.dispose()])),
  };
}

function modelState(m: SpeechModel): string {
  const d = m.download;
  if (d && (d.state === "downloading" || d.state === "verifying")) return `${d.state} ${Math.floor((d.receivedBytes / Math.max(d.totalBytes, 1)) * 100)}%`;
  if (m.verified) return "verified";
  if (d?.state === "failed") return "failed";
  return m.installed ? "unverified" : "not downloaded";
}

function printStatus(io: CliIO, s: SpeechStatus): void {
  io.out(`Speech: ${!s.enabled ? "disabled" : s.ready ? `ready (${s.engine})` : "not ready"}`);
  table([["ENGINE", "AVAILABLE", "STATE", "DETAIL"], ...s.engines.map((e) => [e.id, e.available ? "yes" : "no", e.state, e.detail ?? ""])]).forEach((l) => io.out(l));
  io.out();
  const rows = s.models.map((m) => [m.id, m.kind, `${Math.round(m.bytes / MB)} MB`, modelState(m), m.selected ? "*" : ""]);
  table([["MODEL", "KIND", "SIZE", "STATE", "SELECTED"], ...rows]).forEach((l) => io.out(l));
  if (s.hint) io.out(`\n${s.hint}`);
}

function printTtsStatus(io: CliIO, t: TtsStatus): void {
  const state = t.engine ? `ready (${t.engine}, voice ${t.voice}, speed ${t.speed})` : t.provider === "kokoro-mlx" ? `not ready (${t.state})` : `provider ${t.provider}`;
  io.out(`\nSpeech out: ${state}`);
  if (t.detail) io.out(`  ${t.detail}`);
  if (t.languages.length) io.out(`  languages: ${t.languages.join(", ")} (others use the browser's speechSynthesis)`);
  if (t.hint) io.out(`  ${t.hint}`);
}

/** Plays a WAV file on macOS (afplay ships with the OS). Returns false where there is no player. */
async function play(path: string): Promise<boolean> {
  if (process.platform !== "darwin") return false;
  const r = await runProcess("afplay", [path], { timeoutMs: TTS_REQUEST_TIMEOUT_MS });
  return r.code === 0;
}

/** `jarvis speech say`: one request per sentence; plays each as it arrives, or joins them into --out. */
async function say(io: CliIO, backend: SpeechBackend, args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { voice: { type: "string" }, speed: { type: "string" }, lang: { type: "string" }, out: { type: "string" } } });
  const text = positionals.join(" ").trim();
  if (!text) throw new UsageError(USAGE);
  const sentences = splitSpeechSentences(text);
  const reqs = sentences.map((s) => TtsRequestSchema.safeParse({ text: s, voice: values.voice, speed: values.speed === undefined ? undefined : Number(values.speed), lang: values.lang }));
  const bad = reqs.find((r) => !r.success);
  if (bad && !bad.success) throw new UsageError(`${bad.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}\n${USAGE}`);
  const parts: Uint8Array[] = [];
  const dir = values.out ? null : mkdtempSync(join(tmpdir(), "jarvis-say-"));
  let played = true;
  for (const [i, r] of reqs.entries()) {
    if (!r.success) continue;
    const started = Date.now();
    const wav = await backend.synthesize(r.data);
    io.out(`[${i + 1}/${reqs.length}] ${Date.now() - started} ms: ${r.data.text}`);
    parts.push(wav);
    if (dir && played) {
      const file = join(dir, `${i + 1}.wav`);
      writeFileSync(file, wav);
      played = await play(file);
    }
  }
  const out = values.out ?? (played ? null : join(dir!, "say.wav"));
  if (out) {
    writeFileSync(out, concatWav(parts));
    io.out(`Wrote ${out}`);
  }
  return 0;
}

/** Starts the downloads, then polls status until each model is verified or failed. */
async function download(io: CliIO, backend: SpeechBackend, ids: string[]): Promise<number> {
  for (const id of ids) await backend.startDownload(id);
  const shown = new Map<string, string>();
  const pending = new Set(ids);
  let failed = 0;
  while (pending.size) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const models = (await backend.status()).models;
    for (const id of [...pending]) {
      const m = models.find((x) => x.id === id);
      if (!m) continue;
      const line = modelState(m);
      if (shown.get(id) !== line) io.out(`${id}: ${line}`);
      shown.set(id, line);
      if (m.verified) pending.delete(id);
      else if (m.download?.state === "failed") {
        io.err(`${id}: ${m.download.error ?? "download failed"}`);
        pending.delete(id);
        failed++;
      }
    }
  }
  return failed ? 1 : 0;
}

/** Models to download when none are named: the selected whisper, VAD and (provider "parakeet") Parakeet models that are not verified yet. */
function defaultDownloads(s: SpeechStatus): string[] {
  return s.models.filter((m) => m.selected && !m.verified).map((m) => m.id);
}

export const speechCommand: CommandHandler = async (args, { io, config }) => {
  const [sub, ...rest] = args;
  if (!sub || !["status", "download", "test", "say"].includes(sub)) throw new UsageError(USAGE);
  const admin = new AdminClient(config.paths);
  const backend = (await admin.isRunning()) ? daemonBackend(admin) : localBackend(config);
  try {
    switch (sub) {
      case "status": {
        const s = await backend.status();
        printStatus(io, s);
        // A daemon started before speech out existed has no TTS route; keep the STT report.
        const tts = await backend.ttsStatus().catch((err: unknown) => (err instanceof Error ? err.message : String(err)));
        if (typeof tts === "string") io.out(`\nSpeech out: unknown (${tts})`);
        else printTtsStatus(io, tts);
        return s.ready ? 0 : 1;
      }
      case "download": {
        const ids = rest.length ? rest : defaultDownloads(await backend.status());
        if (ids.length === 0) {
          io.out("Selected speech models are already downloaded and verified.");
          return 0;
        }
        return await download(io, backend, ids);
      }
      case "say":
        return await say(io, backend, rest);
      default: {
        const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { language: { type: "string" }, prompt: { type: "string" } } });
        const wav = new Uint8Array(readFileSync(requireArg(positionals, 0, USAGE)));
        const started = Date.now();
        const q = TranscriptionQuerySchema.safeParse({ language: values.language, prompt: values.prompt });
        if (!q.success) throw new UsageError(`--language must be "auto" or a code like tr or en; --prompt at most 1000 chars.\n${USAGE}`);
        const r = await backend.transcribe(wav, q.data);
        io.out(r.text);
        io.out(`(${r.engine}, language ${r.language ?? "unknown"}, audio ${r.durationMs} ms, took ${Date.now() - started} ms)`);
        return 0;
      }
    }
  } finally {
    await backend.close();
  }
};
