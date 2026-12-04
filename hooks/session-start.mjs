#!/usr/bin/env node
// superskill SessionStart hook: inject a short routing reminder.
// Prints Claude Code hook JSON (hookSpecificOutput.additionalContext). No dependencies.

const context = [
  "<superskill>",
  "The superskill plugin is installed. For product or software work - new apps, features, MVPs, bugs, refactors,",
  "APIs, UI, launches, positioning, growth - invoke the `superskill` skill first: it sizes the work (XS/S/M/L),",
  "picks the playbook, and runs the PM-led pipeline (brief -> PRD -> contract -> work orders -> build -> verify -> launch).",
  "Role subagents: superskill:superskill-frontend, superskill:superskill-backend, superskill:superskill-marketing,",
  "superskill:superskill-reviewer. Skip the skill for quick questions that are not product or code work.",
  "</superskill>",
].join("\n")

const out = { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } }

try {
  process.stdout.write(JSON.stringify(out) + "\n")
} catch {
  // stdout closed early by the host: nothing useful to do.
}
