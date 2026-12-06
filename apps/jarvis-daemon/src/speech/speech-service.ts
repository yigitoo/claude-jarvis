import type { SpeechDownloadProgress, SpeechModel, SpeechStatus, TranscriptionQuery, TranscriptionResult } from "@superskill/protocol";
import type { Config } from "../config/schema.js";
import { errorMessage } from "../errors.js";
import { INSTALL_HINT, speechDisabled, speechFailed } from "./errors.js";
import { isLikelyHallucination } from "./hallucination.js";
import type { ModelStore } from "./model-store.js";
import { EngineUnavailableError, type SpeechEngine } from "./types.js";
import { buildVocabularyPrompt, composePrompt, type VocabularySources } from "./vocabulary.js";
import { parseWav } from "./wav.js";

export type SpeechConfig = Config["speech"];

/** What this computer's people speak; an auto-detected language outside it is a misdetection. */
export const SPOKEN_LANGUAGES: readonly string[] = ["en", "tr"];

/** Hex is tried when chosen as the provider or through the older speech.hex.enabled switch. */
export const hexSelected = (cfg: SpeechConfig): boolean => cfg.provider === "hex" || cfg.hex.enabled;

export interface SpeechServiceDeps {
  config: () => SpeechConfig;
  store: ModelStore;
  whisper: SpeechEngine;
  hex: SpeechEngine;
  parakeet: SpeechEngine;
  vocabulary: () => VocabularySources;
}

/**
 * Facade the HTTP routes and the CLI use. Routes a request to the opted-in provider (Parakeet
 * or Hex) when it can take it, and otherwise to whisper-server; adds the vocabulary prompt and
 * reports model state.
 */
export class SpeechService {
  constructor(private readonly d: SpeechServiceDeps) {}

  /** Engines in preference order. */
  private engines(): SpeechEngine[] {
    const cfg = this.d.config();
    return [...(cfg.provider === "parakeet" ? [this.d.parakeet] : []), ...(hexSelected(cfg) ? [this.d.hex] : []), this.d.whisper];
  }

  async transcribe(wav: Uint8Array, query: TranscriptionQuery = {}, signal?: AbortSignal): Promise<TranscriptionResult> {
    const cfg = this.d.config();
    if (!cfg.enabled) throw speechDisabled();
    const { durationMs } = parseWav(wav);
    // A client asking for "auto" defers to this computer's setting: speech.language "tr" pins Turkish.
    const language = !query.language || query.language === "auto" ? cfg.language : query.language;
    const prompt = composePrompt(buildVocabularyPrompt(this.d.vocabulary()), query.prompt);
    const skipped: string[] = [];
    for (const engine of this.engines()) {
      try {
        let r = await engine.transcribe(wav, { language, prompt, signal });
        // Auto-detect hears Turkish as Icelandic, Azerbaijani... : outside the languages spoken here, decode again as the first non-English one.
        const fallback = SPOKEN_LANGUAGES.find((l) => l !== "en");
        if ((!language || language === "auto") && fallback && r.text.trim() && r.language && r.language !== "auto" && !SPOKEN_LANGUAGES.includes(r.language)) {
          r = await engine.transcribe(wav, { language: fallback, prompt, signal });
        }
        // Noise or silence decoded as a stock phrase is no speech: an empty text, never a request.
        const text = isLikelyHallucination(r.text, prompt) ? "" : r.text;
        return { text, language: r.language, durationMs, engine: engine.id };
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
      provider: cfg.provider,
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
        selected: e.id === cfg.model || e.id === cfg.vadModel || (cfg.provider === "parakeet" && e.id === cfg.parakeet.model),
        ...(download ? { download } : {}),
      };
    });
  }

  /** Starts a download in the background and returns its current progress (for the 202 route). */
  startDownload(id: string): SpeechDownloadProgress {
    const entry = this.d.store.entry(id);
    // Failures are recorded in the progress the status route shows.
    this.d.store.download(id).catch(() => undefined);
    return this.d.store.progress(id) ?? { modelId: id, state: "downloading", receivedBytes: 0, totalBytes: entry.bytes };
  }

  async dispose(): Promise<void> {
    await Promise.all([this.d.whisper.dispose(), this.d.hex.dispose(), this.d.parakeet.dispose()]);
  }
}
