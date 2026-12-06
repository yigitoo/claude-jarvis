import type { SpeechEngineStatus } from "@superskill/protocol";
import { LOOPBACK_HOST, SPEECH_INFERENCE_TIMEOUT_MS, SPEECH_VAD_MIN_SPEECH_MS, SPEECH_VAD_THRESHOLD } from "../constants.js";
import { ServiceError, errorMessage } from "../errors.js";
import { binaryMissing, INSTALL_HINT, modelMissing, speechFailed } from "./errors.js";
import { LoopbackSidecar } from "./sidecar.js";
import type { EngineTranscript, SpeechEngine, TranscribeOptions } from "./types.js";

export interface WhisperServerOptions {
  /** Resolved on every start, so installing whisper.cpp needs no daemon restart. */
  binary: () => string | null;
  /** Selected model id and its verified path (null when not downloaded or not verified). */
  model: () => { id: string; path: string | null };
  /** Verified Silero VAD model path; null runs without --vad. */
  vadModel: () => string | null;
  /** speech.language: a fixed one ("tr") is passed at startup, where whisper-server reliably applies it. */
  language?: () => string | undefined;
  idleMs: () => number;
  env?: NodeJS.ProcessEnv;
  readyTimeoutMs?: number;
  backoffMinMs?: number;
  backoffMaxMs?: number;
}

const HEALTH_PATH = "/health";
const INFERENCE_PATH = "/inference";

/**
 * whisper-server's verbose_json `language` is the full name of the language it decoded in
 * (whisper_lang_str_full). Code -> name pairs from g_lang in whisper.cpp src/whisper.cpp (v1.9.6).
 */
const WHISPER_LANGUAGES =
  "en:english zh:chinese de:german es:spanish ru:russian ko:korean fr:french ja:japanese pt:portuguese tr:turkish pl:polish ca:catalan nl:dutch ar:arabic sv:swedish it:italian id:indonesian hi:hindi fi:finnish vi:vietnamese he:hebrew uk:ukrainian el:greek ms:malay cs:czech ro:romanian da:danish hu:hungarian ta:tamil no:norwegian th:thai ur:urdu hr:croatian bg:bulgarian lt:lithuanian la:latin mi:maori ml:malayalam cy:welsh sk:slovak te:telugu fa:persian lv:latvian bn:bengali sr:serbian az:azerbaijani sl:slovenian kn:kannada et:estonian mk:macedonian br:breton eu:basque is:icelandic hy:armenian ne:nepali mn:mongolian bs:bosnian kk:kazakh sq:albanian sw:swahili gl:galician mr:marathi pa:punjabi si:sinhala km:khmer sn:shona yo:yoruba so:somali af:afrikaans oc:occitan ka:georgian be:belarusian tg:tajik sd:sindhi gu:gujarati am:amharic yi:yiddish lo:lao uz:uzbek fo:faroese ht:haitian_creole ps:pashto tk:turkmen nn:nynorsk mt:maltese sa:sanskrit lb:luxembourgish my:myanmar bo:tibetan tl:tagalog mg:malagasy as:assamese tt:tatar haw:hawaiian ln:lingala ha:hausa ba:bashkir jw:javanese su:sundanese yue:cantonese";
const LANGUAGE_CODES: Record<string, string> = Object.fromEntries(
  WHISPER_LANGUAGES.split(" ").map((pair) => {
    const [code, name] = pair.split(":") as [string, string];
    return [name.replace("_", " "), code];
  }),
);

export interface InferenceJson {
  text?: string;
  language?: string;
  language_probabilities?: Record<string, number>;
  segments?: Array<{ text?: string }>;
  error?: string;
}

/**
 * The `language` form field for whisper-server: "auto", or the primary subtag in lower case
 * ("en-US" -> "en"). whisper-server checks the language only at startup; a per-request value it
 * does not know (such as "en-US") is decoded with no valid language, which in a real run returned
 * mixed-script garbage after 64 s instead of the English transcript.
 */
export function whisperRequestLanguage(language: string | undefined): string | undefined {
  if (!language) return undefined;
  return language === "auto" ? "auto" : language.split("-")[0]!.toLowerCase();
}

/** Code for a whisper-server language name ("turkish" -> "tr"); codes pass through; null for unknown. */
export function whisperLanguageCode(name: string | undefined): string | null {
  const n = name?.trim().toLowerCase();
  if (!n || n === "unknown") return null;
  return LANGUAGE_CODES[n] ?? (n.length <= 3 ? n : null);
}

/**
 * Language of a transcript. A request that names a language is decoded in that language, so it
 * is reported as-is: whisper-server's `language_probabilities` come from a separate detection pass
 * and can name another language (a Turkish clip decoded with language=tr scored "hu" highest in a
 * real run). For "auto", the `language` field is the language it decoded in; the probabilities
 * are only a fallback for builds that do not report it.
 */
export function inferenceLanguage(json: InferenceJson, requested: string | undefined): string | null {
  const lang = whisperRequestLanguage(requested);
  if (lang && lang !== "auto") return lang;
  const decoded = whisperLanguageCode(json.language);
  if (decoded) return decoded;
  const probs = Object.entries(json.language_probabilities ?? {});
  return probs.length ? probs.reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0] : null;
}

/**
 * Transcript text. whisper-server writes every segment followed by "\n" (output_str in
 * examples/server/server.cpp), and segments can end mid-word ("lé\ngy"); a segment that starts a
 * new word carries its own leading space. Dropping the newlines rebuilds the running text.
 */
export function inferenceText(json: InferenceJson): string {
  return (json.text ?? "").replace(/\r?\n/g, "").trim();
}

/** whisper-server arguments: loopback only, the model, and Silero VAD when available. */
export function whisperServerArgs(port: number, modelPath: string, vadModelPath: string | null, language?: string): string[] {
  const vad = vadModelPath
    ? ["--vad", "--vad-model", vadModelPath, "--vad-threshold", String(SPEECH_VAD_THRESHOLD), "--vad-min-speech-duration-ms", String(SPEECH_VAD_MIN_SPEECH_MS)]
    : [];
  const lang = whisperRequestLanguage(language);
  return ["--host", LOOPBACK_HOST, "--port", String(port), "-m", modelPath, ...vad, ...(lang && lang !== "auto" ? ["-l", lang] : [])];
}

/**
 * Owns a single whisper.cpp `whisper-server` child through a LoopbackSidecar: spawned lazily on
 * the first request, kept warm, stopped after `idleMs` without requests, restarted with
 * exponential backoff after a crash. It listens on 127.0.0.1 on a free port and is never exposed.
 */
export class WhisperServerEngine implements SpeechEngine {
  readonly id = "whisper-server" as const;
  private readonly sidecar: LoopbackSidecar;

  constructor(private readonly o: WhisperServerOptions) {
    this.sidecar = new LoopbackSidecar({
      name: "whisper-server",
      healthPath: HEALTH_PATH,
      idleMs: o.idleMs,
      startError: speechFailed,
      readyTimeoutMs: o.readyTimeoutMs,
      backoffMinMs: o.backoffMinMs,
      backoffMaxMs: o.backoffMaxMs,
      launch: () => {
        const binary = o.binary();
        if (!binary) throw binaryMissing();
        const model = o.model();
        if (!model.path) throw modelMissing(model.id);
        const modelPath = model.path;
        return { bin: binary, args: (port) => whisperServerArgs(port, modelPath, o.vadModel(), o.language?.()), env: o.env };
      },
    });
  }

  /** Child pid while running (tests and diagnostics). */
  get pid(): number | null {
    return this.sidecar.pid;
  }

  async status(): Promise<SpeechEngineStatus> {
    const binary = this.o.binary();
    const model = this.o.model();
    const available = binary !== null && model.path !== null;
    const detail = !binary ? INSTALL_HINT : !model.path ? modelMissing(model.id).message : (this.sidecar.lastError ?? `${binary} with ${model.id}`);
    return { id: this.id, available, state: this.sidecar.state, detail };
  }

  async transcribe(wav: Uint8Array, options: TranscribeOptions): Promise<EngineTranscript> {
    try {
      return await this.sidecar.use(async (base) => {
        const form = new FormData();
        form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
        form.append("response_format", "verbose_json");
        form.append("temperature", "0");
        // Skips a second language-detection pass whisper-server otherwise runs on every request
        // (about 40% of the request time on CPU in a real run); `language` still names the decoded language.
        form.append("no_language_probabilities", "true");
        const language = whisperRequestLanguage(options.language);
        if (language) form.append("language", language);
        if (options.prompt) form.append("prompt", options.prompt);
        const signals = [AbortSignal.timeout(SPEECH_INFERENCE_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
        const res = await fetch(base + INFERENCE_PATH, { method: "POST", body: form, signal: AbortSignal.any(signals) });
        const raw = await res.text();
        if (!res.ok) throw speechFailed(`whisper-server answered HTTP ${res.status}: ${raw.slice(0, 200)}`);
        const json = JSON.parse(raw) as InferenceJson;
        if (json.error) throw speechFailed(`whisper-server: ${json.error}`);
        return { text: inferenceText(json), language: inferenceLanguage(json, options.language) };
      });
    } catch (err) {
      if (err instanceof ServiceError) throw err;
      throw speechFailed(`whisper-server request failed: ${errorMessage(err)}${this.sidecar.tailText()}`);
    }
  }

  async dispose(): Promise<void> {
    await this.sidecar.stop();
  }
}
