import type { TaskMode } from "@superskill/protocol";
import { JARVIS_TOOL_NAMES } from "../mcp/jarvis-tools.js";

const MODE_RULES: Record<TaskMode, string> = {
  ask: "Mode: ASK. Read-only: answer the question from the code and docs. Do not modify files or run commands that change state.",
  plan: "Mode: PLAN. Use the superskill PM flow to produce or update plan documents under docs/superskill/ only. Do not edit code.",
  build: "Mode: BUILD. Run the full superskill pipeline, including code changes. Risky actions are sent to the user's phone for approval; if one is denied, adapt instead of retrying the same action.",
};

/**
 * Jarvis instructions appended to the agent's system prompt (or inlined for CLI agents).
 * `persona` (src/persona) comes first: who Jarvis is, plus the voice-mode rules for spoken tasks.
 */
export function jarvisInstructions(mode: TaskMode, computerName: string, brainContext: string, persona = ""): string {
  const t = JARVIS_TOOL_NAMES;
  return [
    persona,
    `You are being driven remotely by the user's phone through Jarvis on the computer "${computerName}".`,
    "Use the superskill skill (skills/superskill) for any product or engineering work: follow its router, pipeline and work-order flow.",
    MODE_RULES[mode],
    `Memory: the Jarvis brain is shared across agents. Use ${t.brainSearch}/${t.brainGet} before deciding things that may have history, and ${t.brainPut} to record durable decisions.`,
    `Reports: when a table, chart or report would help, call ${t.showArtifact} so it appears live on the user's screen.`,
    "Finish with a short spoken-style summary (2-4 plain sentences, no tables or code) because the phone may read it aloud, then a `## Digest` section listing decisions, files touched and follow-ups.",
    brainContext,
  ]
    .filter(Boolean)
    .join("\n\n");
}
