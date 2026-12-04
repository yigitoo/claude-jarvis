import type { Config } from "../config/schema.js";
import { ClaudeCodeAdapter } from "./claude.js";
import { CodexAdapter } from "./codex.js";
import { GeminiAdapter } from "./gemini.js";
import { OpencodeAdapter } from "./opencode.js";
import type { AgentAdapter } from "./types.js";

/** The built-in adapters. Adding an agent = new adapter file + one line here. */
export function builtinAdapters(config: () => Config): AgentAdapter[] {
  return [
    new ClaudeCodeAdapter(),
    new CodexAdapter(),
    new GeminiAdapter({ sandbox: () => config().agents.gemini.sandbox }),
    new OpencodeAdapter(),
  ];
}
