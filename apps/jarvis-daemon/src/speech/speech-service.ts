import type { SpeechDownloadProgress, SpeechModel, SpeechStatus, TranscriptionQuery, TranscriptionResult } from "@superskill/protocol";
import type { Config } from "../config/schema.js";
import { errorMessage } from "../errors.js";
import { downloadHint, INSTALL_HINT, speechDisabled, speechFailed } from "./errors.js";
import type { ModelStore } from "./model-store.js";
import { EngineUnavailableError, type SpeechEngine } from "./types.js";
import { buildVocabularyPrompt, composePrompt, type VocabularySources } from "./vocabulary.js";
import { parseWav } from "./wav.js";

export type SpeechConfig = Config["speech"];

export interface SpeechServiceDeps {
  config: () => SpeechConfig;
  store: ModelStore;
  whisper: SpeechEngine;
  hex: SpeechEngine;
  vocabulary: () => VocabularySources;
}

/**
 * Facade the HTTP routes and the CLI use. Routes a request to Hex (when opted in and able)
 * and otherwise to whisper-server, adds the vocabulary prompt, and reports model state.
 */
export class SpeechService {
  constructor(private readonly d: SpeechServiceDeps) {}

  /** Engines in preference order. */
  private engines(): SpeechEngine[] {
    return this.d.config().hex.enabled ? [this.d.hex, this.d.whisper] : [this.d.whisper];
  }

  async transcribe(wav: Uint8Array, query: TranscriptionQuery = {}, signal?: AbortSignal): Promise<TranscriptionResult> {
    const cfg = this.d.config();
    if (!cfg.enabled) throw speechDisabled();
    const { durationMs } = parseWav(wav);
    const language = query.language ?? cfg.language;
    const prompt = composePrompt(buildVocabularyPrompt(this.d.vocabulary()), query.prompt);
    const skipped: string[] = [];
    for (const engine of this.engines()) {
      try {
        const r = await engine.transcribe(wav, { language, prompt, signal });
        return { text: r.text, language: r.language, durationMs, engine: engine.id };
      } catch (err) {
        if (!(err instanceof EngineUnavailableError)) throw err;
        skipped.push(errorMessage(err));
      }
    }
    throw speechFailed(`No speech engine could take the request: ${skipped.join("; ")}`);
  }

  async status(): Promise<SpeechStatus> {
    const cfg = this.d.config();
    const engines = await Promise.all(this.engines().map((e) => e.status()));
    const serving = cfg.enabled ? (engines.find((e) => e.available) ?? null) : null;
    const whisper = engines.find((e) => e.id === "whisper-server");
    const hint = !cfg.enabled ? "Set speech.enabled to true in config.json." : serving ? undefined : (whisper?.detail ?? INSTALL_HINT);
    return {
      enabled: cfg.enabled,
      ready: serving !== null,
      engine: serving?.id ?? null,
      engines,
      models: this.models(),
      ...(hint ? { hint } : {}),
    };
  }

  models(): SpeechModel[] {
    const cfg = this.d.config();
    const s = this.d.store;
    return s.catalog.entries.map((e) => {
      const download = s.progress(e.id);
      return {
        id: e.id,
        name: e.name,
        kind: e.kind,
        bytes: e.bytes,
        license: e.license,
        languages: [...e.languages],
        multilingual: e.multilingual,
        installed: s.isInstalled(e.id),
        verified: s.isVerified(e.id),
        selected: e.id === cfg.model || e.id === cfg.vadModel,
        ...(download ? { download } : {}),
      };
    });
  }

  /** Starts a download in the background and returns its current progress (for the 202 route). */
  startDownload(id: string): SpeechDownloadProgress {
    this.d.store.entry(id);
    // Failures are recorded in the progress the status route shows.
    this.d.store.download(id).catch(() => undefined);
    return this.d.store.progress(id) ?? { modelId: id, state: "downloading", receivedBytes: 0, totalBytes: this.d.store.entry(id).bytes };
  }

  /** Awaitable download (CLI without a running daemon). */
  download(id: string, signal?: AbortSignal): Promise<string> {
    return this.d.store.download(id, signal);
  }

  /** Model ids needed for the configured setup that are not verified yet. */
  missingModels(): string[] {
    const cfg = this.d.config();
    return [cfg.model, cfg.vadModel].filter((id): id is string => id !== null && !this.d.store.isVerified(id));
  }

  hintForMissing(): string | undefined {
    const missing = this.missingModels();
    return missing.length ? missing.map(downloadHint).join(" ") : undefined;
  }

  async dispose(): Promise<void> {
    await Promise.all([this.d.whisper.dispose(), this.d.hex.dispose()]);
  }
}
