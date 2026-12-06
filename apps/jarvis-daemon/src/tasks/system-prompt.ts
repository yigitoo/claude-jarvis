import type { TaskMode } from "@superskill/protocol";
import { JARVIS_TOOL_NAMES } from "../mcp/jarvis-tools.js";

const MODE_RULES: Record<TaskMode, string> = {
  ask: "Mode: ASK. Read-only: answer the question from the code and docs. Do not modify files or run commands that change state.",
  plan: "Mode: PLAN. Use the superskill PM flow to produce or update plan documents under docs/superskill/ only. Do not edit code.",
  build: "Mode: BUILD. Run the full superskill pipeline, including code changes. Risky actions are sent to the user's phone for approval; if one is denied, adapt instead of retrying the same action.",
  full: "Mode: FULL ACCESS. Run the full superskill pipeline, including code changes, without stopping to ask: the user allowed every step. Only a few critical actions (sudo, disk operations, running downloaded code, secret files, sending email) still go to the user's phone; if one is denied, adapt instead of retrying it.",
};

/**
 * Jarvis instructions appended to the agent's system prompt (or inlined for CLI agents).
 * `persona` (src/persona) comes first: who Jarvis is, plus the voice-mode rules for spoken tasks.
 */
export function jarvisInstructions(mode: TaskMode, computerName: string, brainContext: string, persona = "", browser = false, serverHost: string | null = null): string {
  const t = JARVIS_TOOL_NAMES;
  return [
    persona,
    `You are being driven remotely by the user's phone through Jarvis on the computer "${computerName}".`,
    "Use the superskill skill (skills/superskill) for any product or engineering work: follow its router, pipeline and work-order flow.",
    MODE_RULES[mode],
    `Memory: the Jarvis brain is shared across agents. Use ${t.brainSearch}/${t.brainGet} before deciding things that may have history. Keep it as living notes, not a log: me/profile (who the user is), me/preferences (how they want you to work), people/<name>, projects/<project>, topics/<subject>. When you learn something durable (a preference, a fact about them or someone they know, a decision), ${t.brainGet} the right page, then ${t.brainPut} it back short: one fact per line, what changed replaced, not appended. Never one page per chat: Jarvis keeps chat notes itself. These pages are this user's own; pages under team/ (team/projects/<project>, team/decisions/<topic>) are shared with everyone on this Jarvis, so put only what the whole team should know there. When the user asks to save something to shared or team memory ("ortak hafızaya kaydet", "save this for the team", by voice or text), write it with ${t.brainPut} under team/ (team/<topic> or the page it belongs to) and say in one line what you saved; the other users are notified the moment it is saved.`,
    browser && mode !== "ask"
      ? "Browser: for anything on the web (look something up on a site, fill a form, check a dashboard, use a web app such as WhatsApp Web), use the Claude in Chrome tools (mcp__claude-in-chrome__*): they work in the user's own Chrome, where they are signed in. Start with tabs_context_mcp, open your own tab, and never enter passwords, payment details or one-time codes: ask the user to do those."
      : "",
    "Timers and reminders: call set_timer; it returns at once and fires on its own later. Never use sleep, `&`, run_in_background or osascript delays to wait: your reply is held until every command you started has ended.",
    serverHost
      ? `Where you run: your shell and files are on the server "${serverHost}" (no screen there). The user sees and hears Jarvis on their own computer "${computerName}": to open an app or a page for them, call open_on_computer, never a shell \`open\` or xdg-open.`
      : "",
    "Opening things: use open_on_computer (or `open -a App` / `open <url>`); once it ran without an error, say plainly that it is open. Do not add that you did not see it on screen.",
    `Reports: when a table, chart or report would help, call ${t.showArtifact} so it appears live on the user's screen.`,
    "Finish with a short spoken-style summary (2-4 plain sentences, no tables or code) because the phone may read it aloud, then a `## Digest` section listing decisions, files touched and follow-ups.",
    brainContext,
  ]
    .filter(Boolean)
    .join("\n\n");
}
