import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { SpeechEngineStatus } from "@superskill/protocol";
import { SPEECH_HEX_HEALTH_TIMEOUT_MS, SPEECH_HEX_TIMEOUT_MS } from "../../constants.js";
import { errorMessage } from "../../errors.js";
import { readJson } from "../../util/fs.js";
import { loopbackUrl } from "../../util/url.js";
import { speechFailed } from "../errors.js";
import { EngineUnavailableError, type EngineTranscript, type SpeechEngine, type TranscribeOptions } from "../types.js";

/** Hex local API version this client speaks (anomalyco/hex docs/specs/local-transcription-service.md). */
export const HEX_API_VERSION = "2";

/** Hex answers these when it cannot serve us right now; whisper-server takes the request instead. */
export const HEX_FALLBACK_CODES: ReadonlySet<string> = new Set([
  "stream-busy",
  "model-not-loaded",
  "model-mismatch",
  "model-not-ready",
  "engine-unavailable",
  "queue-full",
  "shutting-down",
]);

/** Owner-only discovery file the running Hex app writes: { port, token, apiVersion }. */
const DiscoverySchema = z.object({ port: z.number().int().min(1).max(65535), token: z.string().min(1), apiVersion: z.string() });
type Discovery = z.infer<typeof DiscoverySchema>;

const TranscriptSchema = z.object({ transcript: z.string(), durationMs: z.number().optional() });
const ErrorBodySchema = z.object({ code: z.string() });

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Where Hex keeps local-api.json on each platform. */
export function defaultHexDiscoveryPath(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  if (platform === "darwin") return join(home, "Library", "Application Support", "hex", "local-api.json");
  if (platform === "win32") return join(env.APPDATA ?? join(home, "AppData", "Roaming"), "hex", "local-api.json");
  return join(env.XDG_DATA_HOME ?? join(home, ".local", "share"), "hex", "local-api.json");
}

export interface HexEngineOptions {
  enabled: () => boolean;
  /** Hex model id to request (must already be prepared in Hex). */
  model: () => string;
  discoveryPath: () => string;
}

/**
 * Opt-in provider that uses a running Hex app's local API (`POST /transcriptions`).
 * Any state where Hex cannot answer (off, not running, wrong API version, busy, model not
 * loaded or mismatched) raises EngineUnavailableError so the router falls back.
 */
export class HexEngine implements SpeechEngine {
  readonly id = "hex" as const;

  constructor(private readonly o: HexEngineOptions) {}

  private discover(): Discovery | null {
    try {
      const parsed = DiscoverySchema.safeParse(readJson<unknown>(this.o.discoveryPath(), null));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  private async healthy(d: Discovery): Promise<boolean> {
    if (d.apiVersion !== HEX_API_VERSION) return false;
    try {
      const res = await fetch(`${loopbackUrl(d.port)}/health`, { headers: { Authorization: `Bearer ${d.token}` }, signal: AbortSignal.timeout(SPEECH_HEX_HEALTH_TIMEOUT_MS) });
      if (!res.ok) return false;
      const body = (await res.json()) as { apiVersion?: unknown };
      return body.apiVersion === HEX_API_VERSION;
    } catch {
      return false;
    }
  }

  /** The discovery record of a healthy Hex, or a reason why there is none. */
  private async connect(): Promise<Discovery | string> {
    if (!this.o.enabled()) return "disabled (set speech.hex.enabled to true)";
    const d = this.discover();
    if (!d) return `not running (no ${this.o.discoveryPath()})`;
    if (!(await this.healthy(d))) return `not healthy or not API ${HEX_API_VERSION}`;
    return d;
  }

  async status(): Promise<SpeechEngineStatus> {
    const c = await this.connect();
    if (typeof c === "string") return { id: this.id, available: false, state: this.o.enabled() ? "unavailable" : "disabled", detail: `Hex ${c}` };
    return { id: this.id, available: true, state: "ready", detail: `Hex on 127.0.0.1:${c.port}, model ${this.o.model()}` };
  }

  async transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript> {
    const c = await this.connect();
    if (typeof c === "string") throw new EngineUnavailableError(`Hex ${c}`);
    const q = new URLSearchParams({ model: this.o.model() });
    if (options.language) q.set("language", options.language);
    const signals = [AbortSignal.timeout(SPEECH_HEX_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
    let res: Response;
    try {
      res = await fetch(`${loopbackUrl(c.port)}/transcriptions?${q}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "audio/wav" },
        body: wav,
        signal: AbortSignal.any(signals),
      });
    } catch (err) {
      throw new EngineUnavailableError(`Hex request failed: ${errorMessage(err)}`);
    }
    const raw = await res.text();
    if (!res.ok) {
      const err = ErrorBodySchema.safeParse(parseJson(raw));
      const code = err.success ? err.data.code : "";
      if (HEX_FALLBACK_CODES.has(code) || res.status === 503) throw new EngineUnavailableError(`Hex answered ${res.status} ${code}`.trim());
      throw speechFailed(`Hex answered HTTP ${res.status}${code ? ` ${code}` : ""}`);
    }
    const parsed = TranscriptSchema.safeParse(parseJson(raw));
    if (!parsed.success) throw speechFailed("Hex returned an unexpected transcription body");
    const lang = options.language && options.language !== "auto" ? options.language : null;
    return { text: parsed.data.transcript.trim(), language: lang };
  }

  async dispose(): Promise<void> {
    // Hex owns its own process; nothing to release.
  }
}
