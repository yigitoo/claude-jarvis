import { hostname } from "node:os";
import { z } from "zod";
import { ActionSchema, AgentIdSchema, CreateTaskRequestSchema, IdSchema, TaskModeSchema } from "@superskill/protocol";
import {
  APPROVAL_TIMEOUT_MS,
  BRAIN_CONTEXT_CHARS,
  BRAIN_CONTEXT_PAGES,
  DEFAULT_MAX_TURNS,
  DEFAULT_PORT,
} from "../constants.js";

export const WorkspaceConfigSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(120),
  path: z.string().min(1),
});
export type WorkspaceConfig = z.infer<typeof WorkspaceConfigSchema>;

export const MediaCommandSchema = z.enum(["play-pause", "next", "previous", "volume-up", "volume-down", "mute"]);
export type MediaCommand = z.infer<typeof MediaCommandSchema>;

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

export const ConfigSchema = z.object({
  name: z.string().min(1).max(64).default(defaultName),
  port: z.number().int().min(1).max(65535).default(DEFAULT_PORT),
  /** Base URL the phone uses, e.g. https://mybox.tail1234.ts.net (from `tailscale serve`). */
  publicUrl: z.string().url().nullable().default(null),
  workspaces: z.array(WorkspaceConfigSchema).default([]),
  actions: z.array(ActionConfigSchema).default([]),
  defaultAgent: AgentIdSchema.default("claude-code"),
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
  agents: z.object({ gemini: z.object({ sandbox: z.boolean().default(false) }).default({}) }).default({}),
  /** Override where the built PWA lives (default: ../jarvis-app/dist next to the daemon). */
  appDir: z.string().nullable().default(null),
});
export type Config = z.infer<typeof ConfigSchema>;
