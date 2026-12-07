import { hostname } from "node:os";
import { z } from "zod";
import { ActionSchema, AgentIdSchema, ClaudeEffortSchema, DEFAULT_CLAUDE_EFFORT, MediaCommandSchema, CreateTaskRequestSchema, IdSchema, SpeechLanguageSchema, TaskModeSchema, TtsProviderSchema, TtsSpeedSchema, TtsVoiceSchema } from "@superskill/protocol";
import {
  APPROVAL_TIMEOUT_MS,
  BRAIN_CONTEXT_CHARS,
  BRAIN_CONTEXT_PAGES,
  DEFAULT_MAX_TURNS,
  DEFAULT_PORT,
  SPEECH_IDLE_MINUTES_DEFAULT,
} from "../constants.js";
import { CLAUDE_CODE_AGENT_ID } from "../agents/types.js";
import { DEFAULT_PARAKEET_MODEL_ID, DEFAULT_VAD_MODEL_ID, DEFAULT_WHISPER_MODEL_ID } from "../speech/catalog.js";
import { DEFAULT_KOKORO_MODEL, DEFAULT_KOKORO_VOICE } from "../speech/tts/kokoro-voices.js";

export const WorkspaceConfigSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(120),
  path: z.string().min(1),
  /** Icon picked in the app; absent = folder. */
  icon: z.string().max(32).optional(),
  /** SSH destination: the project lives on that server and `path` is a path there. */
  host: z.string().optional(),
  /** GitHub "owner/name" it was cloned from (in the app). */
  repo: z.string().optional(),
});
export type WorkspaceConfig = z.infer<typeof WorkspaceConfigSchema>;

/** Stored prompt for kind=task actions. */
export const ActionTaskSchema = z.object({
  workspaceId: IdSchema,
  prompt: CreateTaskRequestSchema.shape.prompt,
  mode: TaskModeSchema.default("ask"),
  agent: AgentIdSchema.optional(),
});

/** Computer-side action definition: the protocol Action plus what is needed to execute it. */
export const ActionConfigSchema = ActionSchema.extend({ task: ActionTaskSchema.optional() }).superRefine((a, ctx) => {
  if (a.kind === "task" && !a.task) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "task actions need a stored task" });
  if (a.kind === "media" && !MediaCommandSchema.safeParse(a.target).success) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `media target must be one of ${MediaCommandSchema.options.join(", ")}` });
  }
  if (a.kind === "open-url" && !/^https?:\/\//i.test(a.target)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "open-url targets must be http(s) URLs" });
  }
});
export type ActionConfig = z.infer<typeof ActionConfigSchema>;

const defaultName = (): string => hostname().split(".")[0] || "computer";

/** What Jarvis calls the person at this computer (`jarvis setup`). Stays in the local config only. */
export const UserNameSchema = z.string().trim().min(1).max(64);

export const ConfigSchema = z.object({
  name: z.string().min(1).max(64).default(defaultName),
  user: z.object({ name: UserNameSchema.nullable().default(null) }).default({}),
  port: z.number().int().min(1).max(65535).default(DEFAULT_PORT),
  /** Base URL the phone uses, e.g. https://mybox.tail1234.ts.net (from `tailscale serve`). */
  publicUrl: z.string().url().nullable().default(null),
  workspaces: z.array(WorkspaceConfigSchema).default([]),
  /** Where the HUD's and Home's weather is for (Open-Meteo; only these coordinates are sent). */
  weather: z
    .object({
      place: z.string().min(1).max(64).default("Istanbul"),
      latitude: z.number().min(-90).max(90).default(41.01),
      longitude: z.number().min(-180).max(180).default(28.98),
    })
    .default({}),
  /** Older single Gmail account (its app password was in email.secret); moved into emailAccounts on start. */
  email: z.object({ address: z.string().min(3), fromName: z.string().nullable().default(null) }).nullable().default(null),
  /** Sending accounts. Passwords are in email.secrets.json (owner-only), keyed by account id. */
  emailAccounts: z
    .array(
      z.object({
        id: z.string().min(1),
        address: z.string().min(3),
        fromName: z.string().nullable().default(null),
        provider: z.enum(["gmail", "outlook", "icloud", "yandex", "zoho", "custom"]).default("gmail"),
        host: z.string().min(1),
        port: z.number().int(),
        security: z.enum(["tls", "starttls"]).default("tls"),
        username: z.string().min(1),
        isDefault: z.boolean().default(false),
        /** Owner on a shared hub; absent = the first user (accounts from before users). */
        userId: z.string().optional(),
      }),
    )
    .default([]),
  actions: z.array(ActionConfigSchema).default([]),
  defaultAgent: AgentIdSchema.default(CLAUDE_CODE_AGENT_ID),
  /** Auto-approve medium-risk tool calls in build mode (edits inside the workspace, test/build/lint). */
  autoApproveMedium: z.boolean().default(false),
  approvalTimeoutMs: z.number().int().min(10_000).max(3_600_000).default(APPROVAL_TIMEOUT_MS),
  /** Optional Claude model id or alias; null = DEFAULT_CLAUDE_MODEL (Settings > Model picks per user). */
  model: z.string().min(1).nullable().default(null),
  maxTurns: z.number().int().min(1).max(1000).default(DEFAULT_MAX_TURNS),
  /**
   * How hard Claude thinks before answering. Jarvis sets its own level instead of inheriting the
   * Claude Code user setting (often "high"), which made everyday replies slow. The app's Settings > Model overrides it per task.
   */
  effort: ClaudeEffortSchema.default(DEFAULT_CLAUDE_EFFORT),
  brain: z
    .object({
      enabled: z.boolean().default(true),
      contextChars: z.number().int().min(0).max(20_000).default(BRAIN_CONTEXT_CHARS),
      contextPages: z.number().int().min(0).max(20).default(BRAIN_CONTEXT_PAGES),
    })
    .default({}),
  /** Local speech-to-text. Audio never leaves this computer. */
  speech: z
    .object({
      enabled: z.boolean().default(true),
      /** Catalog id of the whisper model (`jarvis speech status` lists them). */
      model: z.string().min(1).default(DEFAULT_WHISPER_MODEL_ID),
      /** Silero VAD catalog id; null disables --vad. */
      vadModel: z.string().min(1).nullable().default(DEFAULT_VAD_MODEL_ID),
      /** Default language hint ("auto", "en", "tr"); a request's ?language= wins. */
      language: SpeechLanguageSchema.default("auto"),
      /** Explicit whisper-server path; null = search PATH and the Homebrew prefixes. */
      binaryPath: z.string().min(1).nullable().default(null),
      /** Stop the warm whisper-server after this many idle minutes. */
      idleMinutes: z.number().min(0.1).max(24 * 60).default(SPEECH_IDLE_MINUTES_DEFAULT),
      /** Extra words for the Whisper prompt (names, jargon) on top of workspace, project and agent names. */
      vocabulary: z.array(z.string().min(1).max(80)).max(200).default([]),
      /**
       * Preferred engine. "whisper" (default) = whisper-server only; "parakeet" = NVIDIA Parakeet via
       * transcribe.cpp first (English only); "hex" = a running Hex app first. Every choice falls back
       * to whisper-server when the preferred engine cannot take a request.
       */
      provider: z.enum(["whisper", "parakeet", "hex"]).default("whisper"),
      /** Parakeet provider (used when speech.provider is "parakeet"). */
      parakeet: z
        .object({
          /** Catalog id of the Parakeet GGUF (`jarvis speech download <id>`). */
          model: z.string().min(1).default(DEFAULT_PARAKEET_MODEL_ID),
          /** Explicit transcribe-cli path; null = $JARVIS_TRANSCRIBE_CLI, PATH, then the Homebrew prefixes. */
          binaryPath: z.string().min(1).nullable().default(null),
        })
        .default({}),
      /** Opt-in: use an installed, running Hex app's local API first (falls back to whisper-server). Same as speech.provider "hex". */
      hex: z
        .object({
          enabled: z.boolean().default(false),
          /** Hex model id; must be prepared in Hex. */
          model: z.string().min(1).default("whisper_large_v3_turbo"),
          /** Override the discovery file (default: Hex's data folder / local-api.json). */
          discoveryPath: z.string().min(1).nullable().default(null),
        })
        .default({}),
      /**
       * Speech out. "browser" (default): the app speaks with the Web Speech API. "kokoro-mlx": the
       * daemon speaks with Kokoro-82M through mlx-audio (Apple Silicon; no Turkish, the app falls
       * back to the browser for languages it lacks). "off": no speech out.
       */
      tts: z
        .object({
          provider: TtsProviderSchema.default("browser"),
          /** Kokoro voice id; bm_george is a British male voice. */
          voice: TtsVoiceSchema.default(DEFAULT_KOKORO_VOICE),
          speed: TtsSpeedSchema.default(1),
          /** Hugging Face repo id of the MLX weights. */
          model: z.string().min(3).max(96).regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/).default(DEFAULT_KOKORO_MODEL),
          /** Explicit mlx_audio.server path; null = python below, $JARVIS_MLX_AUDIO_SERVER, PATH, ~/.local/bin, Homebrew. */
          binaryPath: z.string().min(1).nullable().default(null),
          /** A Python with mlx-audio installed, run as `python -m mlx_audio.server` (used when binaryPath is null). */
          python: z.string().min(1).nullable().default(null),
          /** Stop the warm mlx-audio server after this many idle minutes. */
          idleMinutes: z.number().min(0.1).max(24 * 60).default(SPEECH_IDLE_MINUTES_DEFAULT),
          /** Turkish replies: EMA Lightning in its own venv (python/ema_server.py). */
          turkish: z
            .object({
              enabled: z.boolean().default(true),
              /** Python of the venv with ema-lightning; null = ~/.jarvis/tts-tr/bin/python. */
              python: z.string().min(1).nullable().default(null),
              /** Semitones; 0 keeps EMA's own voice (shifting it sounds processed). */
              pitch: z.number().min(-12).max(12).default(0),
            })
            .default({}),
        })
        .default({}),
    })
    .default({}),
  /** Jarvis persona appended to every agent run. Built-in: src/persona/jarvis.md; ~/.jarvis/persona.md overrides it. */
  persona: z
    .object({
      enabled: z.boolean().default(true),
      /** A persona file that wins over ~/.jarvis/persona.md and the built-in one. */
      path: z.string().min(1).nullable().default(null),
    })
    .default({}),
  agents: z
    .object({
      gemini: z.object({ sandbox: z.boolean().default(false) }).default({}),
      // Claude Code with `--chrome`: the Claude in Chrome extension, in the user's own browser.
      claude: z.object({ chrome: z.boolean().default(true) }).default({}),
    })
    .default({}),
  /** Override where the built PWA lives (default: ../jarvis-app/dist next to the daemon). */
  appDir: z.string().nullable().default(null),
});
export type Config = z.infer<typeof ConfigSchema>;
