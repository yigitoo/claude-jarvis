#!/usr/bin/env node
// superskill SessionStart hook: inject a short routing reminder.
// Prints Claude Code hook JSON (hookSpecificOutput.additionalContext). No dependencies.

const context = [
  "<superskill>",
  "The superskill skill pack is installed. Before any response - including clarifying questions - invoke the",
  "`superskill:superskill` router skill if there is even a small chance a pack skill applies: product and software work",
  "(ideas, features, bugs, APIs, UI, security, scale, launches, growth) and also learning, math, papers, ML/RL",
  "experiments, research, data analysis, prototyping and deep discussion. The router names the exact skill to open.",
  "Role subagents: superskill:superskill-frontend, superskill:superskill-backend, superskill:superskill-marketing,",
  "superskill:superskill-reviewer.",
  "</superskill>",
].join("\n")

const out = { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } }

try {
  process.stdout.write(JSON.stringify(out) + "\n")
} catch {
  // stdout closed early by the host: nothing useful to do.
}
