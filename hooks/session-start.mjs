#!/usr/bin/env node
// superskill SessionStart hook: inject the full router skill (skills/superskill/SKILL.md).
// The file is read relative to this script, so it works from a plugin install, a clone, and
// after /clear or compaction (hooks.json matcher: startup|clear|compact).
// Prints Claude Code hook JSON (hookSpecificOutput.additionalContext). No dependencies.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const skillDir = path.resolve(here, "..", "skills", "superskill")
const skillFile = path.join(skillDir, "SKILL.md")

let body
try {
  body = fs.readFileSync(skillFile, "utf8").trimEnd()
} catch {
  body = [
    "Error reading the superskill router (" + skillFile + ").",
    "Before any response - including clarifying questions - invoke the `superskill:superskill` skill",
    "if there is even a 1% chance a pack skill applies.",
  ].join("\n")
}

const context = [
  "<EXTREMELY_IMPORTANT>",
  "You have the superskill skill pack.",
  "",
  "Below is the full content of your 'superskill:superskill' skill - your introduction to the pack. It is already",
  "loaded; do not invoke it again. For every other skill, use the Skill tool.",
  "Its `references/` paths are relative to: " + skillDir,
  "Role subagents: superskill:superskill-frontend, superskill:superskill-backend, superskill:superskill-marketing,",
  "superskill:superskill-reviewer.",
  "",
  body,
  "</EXTREMELY_IMPORTANT>",
].join("\n")

const out = { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: context } }

try {
  process.stdout.write(JSON.stringify(out) + "\n")
} catch {
  // stdout closed early by the host: nothing useful to do.
}
