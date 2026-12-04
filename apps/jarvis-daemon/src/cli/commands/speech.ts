import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { SpeechStatusSchema, TranscriptionQuerySchema, TranscriptionResultSchema, type SpeechModel, type SpeechStatus, type TranscriptionQuery, type TranscriptionResult } from "@superskill/protocol";
import { AdminClient } from "../../admin/client.js";
import { adminRoutes, adminSpeechDownloadPath } from "../../admin/contract.js";
import { builtinAdapters } from "../../agents/index.js";
import { AgentRegistry } from "../../agents/registry.js";
import { BrainStore } from "../../brain/brain-store.js";
import type { ConfigStore } from "../../config/config.js";
import { SPEECH_INFERENCE_TIMEOUT_MS, SPEECH_READY_TIMEOUT_MS } from "../../constants.js";
import { createSpeechService, daemonVocabulary } from "../../speech/create.js";
import type { SpeechService } from "../../speech/speech-service.js";
import { requireArg, table, UsageError, type CliIO, type CommandHandler } from "../io.js";

const USAGE = "usage: jarvis speech status | download [model...] (e.g. parakeet-unified-en-q8_0) | test <file.wav> [--language tr|en|auto] [--prompt TEXT]";
const POLL_MS = 1000;
const MB = 1024 * 1024;

/** The same three operations, served by the running daemon (warm engine) or in this process. */
interface SpeechBackend {
  status(): Promise<SpeechStatus>;
  startDownload(id: string): Promise<void>;
  transcribe(wav: Uint8Array, q: TranscriptionQuery): Promise<TranscriptionResult>;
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
    close: async () => undefined,
  };
}

function localBackend(config: ConfigStore): SpeechBackend {
  const agents = new AgentRegistry(builtinAdapters(() => config.get()), () => config.get().defaultAgent);
  const service: SpeechService = createSpeechService(config, daemonVocabulary(config, new BrainStore(config.paths.brainDir), agents));
  return {
    status: () => service.status(),
    startDownload: async (id) => void service.startDownload(id),
    transcribe: (wav, q) => service.transcribe(wav, q),
    close: () => service.dispose(),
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
  if (!sub || !["status", "download", "test"].includes(sub)) throw new UsageError(USAGE);
  const admin = new AdminClient(config.paths);
  const backend = (await admin.isRunning()) ? daemonBackend(admin) : localBackend(config);
  try {
    switch (sub) {
      case "status": {
        const s = await backend.status();
        printStatus(io, s);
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
