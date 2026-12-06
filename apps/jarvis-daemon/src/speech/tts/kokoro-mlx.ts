import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { LOOPBACK_HOST, TTS_PROBE_TIMEOUT_MS, TTS_PROBE_TTL_MS, TTS_REQUEST_TIMEOUT_MS } from "../../constants.js";
import { ServiceError, errorMessage } from "../../errors.js";
import { findOnPath } from "../../util/which.js";
import type { MlxAudioLauncher } from "../binary.js";
import { runProcess } from "../process.js";
import { LoopbackSidecar } from "../sidecar.js";
import { parseWav } from "../wav.js";
import { KOKORO_INSTALL_HINT, kokoroDownloadHint, ttsFailed, ttsLanguageUnsupported, ttsUnavailable } from "./errors.js";
import { chooseKokoroVoice, DEFAULT_KOKORO_VOICE, KOKORO_LANGUAGES, KOKORO_VOICES } from "./kokoro-voices.js";
import { respellForEnglish } from "./respell.js";
import type { SpeechSynth, SynthesizeOptions, SynthStatus } from "./types.js";

/** OpenAI-compatible endpoint of `mlx_audio.server` (mlx_audio/server.py, SpeechRequest). */
const SPEECH_PATH = "/v1/audio/speech";
/** mlx_audio.server answers GET / with a welcome JSON once uvicorn is up. */
const HEALTH_PATH = "/";
/** Modules the server and Kokoro import: the `server` extra (fastapi, uvicorn, webrtcvad) and misaki with its `en` extra (num2words: a bare misaki imports, then fails on the first sentence). */
const REQUIRED_MODULES = ["mlx_audio", "fastapi", "uvicorn", "webrtcvad", "misaki", "num2words", "en_core_web_sm"] as const;
/**
 * mlx-audio's CORS default is "*"; MLX_AUDIO_ALLOWED_ORIGINS (read at import in server.py)
 * narrows it to an origin no browser page has, so web pages cannot call the loopback server.
 */
const NO_BROWSER_ORIGIN = "http://jarvis-daemon.invalid";

export const KOKORO_LANGUAGE_TAGS = Object.keys(KOKORO_LANGUAGES);

export interface KokoroMlxOptions {
  /** speech.tts.provider is "kokoro-mlx". */
  enabled: () => boolean;
  /** Resolved per start, so installing mlx-audio needs no daemon restart. */
  launcher: () => MlxAudioLauncher | null;
  /** Hugging Face repo id of the MLX weights. */
  model: () => string;
  idleMs: () => number;
  /** "darwin-arm64" on Apple Silicon; injectable for tests. */
  platform?: () => string;
  /** Environment of the child and of the cache lookup (HF_HOME, HF_HUB_CACHE). */
  env?: NodeJS.ProcessEnv;
  /** Checks that the launcher's Python can import the server and Kokoro; null = fine, else the missing modules. */
  probe?: (launcher: MlxAudioLauncher) => Promise<string | null>;
  readyTimeoutMs?: number;
  requestTimeoutMs?: number;
  backoffMinMs?: number;
  backoffMaxMs?: number;
}

/** Where huggingface_hub keeps downloads: $HF_HUB_CACHE, else $HF_HOME/hub, else ~/.cache/huggingface/hub. */
export function huggingFaceCacheDir(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  if (env.HF_HUB_CACHE) return env.HF_HUB_CACHE;
  return join(env.HF_HOME ?? join(env.XDG_CACHE_HOME ?? join(home, ".cache"), "huggingface"), "hub");
}

/** The repo has a snapshot with config.json and weights in the Hugging Face cache. */
export function isModelCached(repo: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const snapshots = join(huggingFaceCacheDir(env), `models--${repo.replace("/", "--")}`, "snapshots");
  try {
    return readdirSync(snapshots).some((rev) => {
      const dir = join(snapshots, rev);
      return existsSync(join(dir, "config.json")) && readdirSync(dir).some((f) => f.endsWith(".safetensors"));
    });
  } catch {
    return false;
  }
}

/** mlx_audio.server flags: loopback only, and its UI log dir outside the daemon's cwd. */
export function mlxAudioServerArgs(launcher: MlxAudioLauncher, port: number, logDir: string): string[] {
  return [...launcher.prefix, "--host", LOOPBACK_HOST, "--port", String(port), "--log-dir", logDir];
}

/** Body of POST /v1/audio/speech. WAV is encoded by miniaudio; mp3 (the server default) would need ffmpeg. */
export function speechRequestBody(model: string, text: string, voice: string, speed: number, langCode: string): Record<string, unknown> {
  return { model, input: text, voice, speed, lang_code: langCode, response_format: "wav" };
}

/**
 * The Python behind a launcher: the launcher itself for `python -m`, else the entry point's
 * shebang interpreter when it is a Python (pip and uv write an absolute one). Null when unknown.
 */
export function launcherPython(launcher: MlxAudioLauncher, env: NodeJS.ProcessEnv = process.env): string | null {
  if (launcher.prefix.length) return launcher.bin;
  let first: string;
  try {
    first = readFileSync(launcher.bin, "utf8").slice(0, 512).split("\n")[0] ?? "";
  } catch {
    return null;
  }
  if (!first.startsWith("#!")) return null;
  const [interp, arg] = first.slice(2).trim().split(/\s+/);
  const python = interp?.endsWith("/env") ? (arg ? findOnPath(arg, env) : null) : (interp ?? null);
  return python && /python[\d.]*$/.test(python) ? python : null;
}

/** Default probe: `python -c "import ..."` for each required module; returns the missing ones. */
export async function probePythonModules(python: string, env?: NodeJS.ProcessEnv): Promise<string | null> {
  const script = `import importlib.util,sys;m=[n for n in sys.argv[1:] if importlib.util.find_spec(n) is None];print(",".join(m))`;
  try {
    const r = await runProcess(python, ["-c", script, ...REQUIRED_MODULES], { timeoutMs: TTS_PROBE_TIMEOUT_MS, env });
    if (r.code !== 0) return `python check failed (${r.stderr.trim().split("\n").pop() ?? `exit ${r.code}`})`;
    const missing = r.stdout.trim();
    return missing ? `missing Python modules: ${missing.split(",").join(", ")}` : null;
  } catch (err) {
    return `cannot run ${python}: ${errorMessage(err)}`;
  }
}

/**
 * Opt-in speech-out engine: Kokoro-82M on MLX (Apple Silicon) through mlx-audio's
 * OpenAI-compatible `mlx_audio.server`, run as a lazily spawned, idle-stopped loopback sidecar.
 * Languages without a Kokoro voice (Turkish among them) are refused with tts_language_unsupported
 * so the app falls back to the browser's speechSynthesis.
 */
export class KokoroMlxSynth implements SpeechSynth {
  readonly id = "kokoro-mlx" as const;
  private readonly sidecar: LoopbackSidecar;
  private probed: { bin: string; at: number; result: string | null } | null = null;

  constructor(private readonly o: KokoroMlxOptions) {
    this.sidecar = new LoopbackSidecar({
      name: "mlx_audio.server",
      healthPath: HEALTH_PATH,
      idleMs: o.idleMs,
      startError: ttsFailed,
      readyTimeoutMs: o.readyTimeoutMs,
      backoffMinMs: o.backoffMinMs,
      backoffMaxMs: o.backoffMaxMs,
      launch: () => {
        const launcher = o.launcher();
        if (!launcher) throw ttsUnavailable(`mlx-audio not found. ${KOKORO_INSTALL_HINT}`);
        const env = { ...(o.env ?? process.env), MLX_AUDIO_ALLOWED_ORIGINS: NO_BROWSER_ORIGIN };
        return { bin: launcher.bin, args: (port) => mlxAudioServerArgs(launcher, port, join(tmpdir(), "jarvis-mlx-audio")), env };
      },
    });
  }

  /** Child pid while running (tests and diagnostics). */
  get pid(): number | null {
    return this.sidecar.pid;
  }

  private platform(): string {
    return this.o.platform?.() ?? `${process.platform}-${process.arch}`;
  }

  private async probe(launcher: MlxAudioLauncher): Promise<string | null> {
    const now = Date.now();
    if (this.probed && this.probed.bin === launcher.bin && now - this.probed.at < TTS_PROBE_TTL_MS) return this.probed.result;
    let result: string | null;
    if (this.o.probe) result = await this.o.probe(launcher);
    else {
      const python = launcherPython(launcher, this.o.env);
      result = python ? await probePythonModules(python, this.o.env) : null;
    }
    this.probed = { bin: launcher.bin, at: now, result };
    return result;
  }

  /** Why this engine cannot run, with the hint; null when it can. */
  private async unavailable(): Promise<{ state: string; detail: string; hint?: string } | null> {
    if (!this.o.enabled()) return { state: "disabled", detail: 'Kokoro is off (set speech.tts.provider to "kokoro-mlx")' };
    const platform = this.platform();
    if (platform !== "darwin-arm64") return { state: "unavailable", detail: `Kokoro via MLX needs macOS on Apple Silicon (this computer is ${platform})` };
    const launcher = this.o.launcher();
    if (!launcher) return { state: "unavailable", detail: "mlx-audio not found", hint: KOKORO_INSTALL_HINT };
    const broken = await this.probe(launcher);
    if (broken) return { state: "unavailable", detail: `mlx-audio at ${launcher.bin}: ${broken}`, hint: KOKORO_INSTALL_HINT };
    const model = this.o.model();
    if (!isModelCached(model, this.o.env)) return { state: "unavailable", detail: `Model ${model} is not in the Hugging Face cache`, hint: kokoroDownloadHint(model, DEFAULT_KOKORO_VOICE) };
    return null;
  }

  async status(): Promise<SynthStatus> {
    const why = await this.unavailable();
    const voices = [...KOKORO_VOICES];
    if (why) return { available: false, ...why, languages: [], voices };
    const launcher = this.o.launcher()!;
    const detail = this.sidecar.lastError ?? `${[launcher.bin, ...launcher.prefix].join(" ")} with ${this.o.model()}`;
    return { available: true, state: this.sidecar.state, detail, languages: KOKORO_LANGUAGE_TAGS, voices };
  }

  async synthesize(text: string, options: SynthesizeOptions): Promise<Uint8Array<ArrayBuffer>> {
    const why = await this.unavailable();
    if (why) throw ttsUnavailable(why.hint ? `${why.detail}. ${why.hint}` : why.detail);
    const choice = chooseKokoroVoice(options.voice, options.lang);
    if (!choice) throw ttsLanguageUnsupported(options.lang ?? options.voice, KOKORO_LANGUAGE_TAGS);
    const body = JSON.stringify(speechRequestBody(this.o.model(), choice.langCode === "a" || choice.langCode === "b" ? respellForEnglish(text) : text, choice.voice, options.speed, choice.langCode));
    try {
      return await this.sidecar.use(async (base) => {
        const signals = [AbortSignal.timeout(this.o.requestTimeoutMs ?? TTS_REQUEST_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
        const res = await fetch(base + SPEECH_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.any(signals) });
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!res.ok) throw ttsFailed(`mlx_audio.server answered HTTP ${res.status}: ${new TextDecoder().decode(bytes.subarray(0, 300))}`);
        try {
          parseWav(bytes);
        } catch {
          throw ttsFailed("mlx_audio.server did not return a WAV file");
        }
        return bytes;
      });
    } catch (err) {
      if (err instanceof ServiceError) throw err;
      throw ttsFailed(`mlx_audio.server request failed: ${errorMessage(err)}${this.sidecar.tailText()}`);
    }
  }

  async dispose(): Promise<void> {
    await this.sidecar.stop();
  }
}
