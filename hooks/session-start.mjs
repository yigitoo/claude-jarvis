#!/usr/bin/env node
// superskill SessionStart hook: a short reminder, not the whole skill (keep the context bill small).
import fs from "node:fs"
import path from "node:path"

let cwd = process.cwd()
try {
  const input = JSON.parse(fs.readFileSync(0, "utf8") || "{}")
  if (input.cwd) cwd = input.cwd
} catch {}

let docsDir = "docs/superskill"
try { docsDir = JSON.parse(fs.readFileSync(path.join(cwd, ".superskill", "config.json"), "utf8")).docsDir || docsDir } catch {}
const hasWorkspace = fs.existsSync(path.join(cwd, docsDir))
const hasLedger = fs.existsSync(path.join(cwd, ".superskill", "ledger.md"))

const lines = [
  "superskill is installed: a PM-led product studio (PM, Frontend with ui-taste, Backend, Marketing, QA).",
  "For product or software work (build, feature, bug, API, UI, launch, positioning, review, ship), invoke the `superskill` skill first, size the work (XS/S/M/L), and route to the right playbook.",
  "Rules: contracts before code; tests first; evidence before claims; after the user approves a plan, make logged rulings instead of stalling.",
]
if (hasWorkspace) lines.push(`This project has a superskill workspace at ${docsDir}/ - read its brief and PRDs before changing scope.`)
if (hasLedger) lines.push("An orchestration ledger exists at .superskill/ledger.md - after a /clear or compaction, read it to recover the current phase, work orders and rulings.")

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: lines.join("\n") },
}))
