import { hostname } from "node:os";
import { z } from "zod";
import { ActionSchema, AgentIdSchema, MediaCommandSchema, CreateTaskRequestSchema, IdSchema, SpeechLanguageSchema, TaskModeSchema, TtsProviderSchema, TtsSpeedSchema, TtsVoiceSchema } from "@superskill/protocol";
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
  actions: z.array(ActionConfigSchema).default([]),
  defaultAgent: AgentIdSchema.default(CLAUDE_CODE_AGENT_ID),
  /** Auto-approve medium-risk tool calls in build mode (edits inside the workspace, test/build/lint). */
  autoApproveMedium: z.boolean().default(false),
  approvalTimeoutMs: z.number().int().min(10_000).max(3_600_000).default(APPROVAL_TIMEOUT_MS),
  /** Optional Claude model id or alias; null = Claude Code's own default. */
  model: z.string().min(1).nullable().default(null),
  maxTurns: z.number().int().min(1).max(1000).default(DEFAULT_MAX_TURNS),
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
  agents: z.object({ gemini: z.object({ sandbox: z.boolean().default(false) }).default({}) }).default({}),
  /** Override where the built PWA lives (default: ../jarvis-app/dist next to the daemon). */
  appDir: z.string().nullable().default(null),
});
export type Config = z.infer<typeof ConfigSchema>;
