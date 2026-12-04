#!/usr/bin/env node
// superskill destructive-command guard (PreToolUse on Bash). OPT-IN, off by default.
// Turn it on with any of:
//   - plugin option `destructive_guard` = true   (/plugin -> superskill -> configure, or /config)
//   - environment variable SUPERSKILL_GUARD=1
//   - an empty file .superskill/guard in the project
// When on, commands that can destroy work or data get a "ask" decision with the reason, so the
// user confirms them. Scratch deletes (/tmp, node_modules, build outputs, caches) pass.
// Pattern-based and best-effort: for a hard stop use permission deny rules in settings.json.
// Inspired by gstack's /careful (MIT, Garry Tan) - see NOTICE.md.

import fs from "node:fs"
import path from "node:path"

const truthy = (v) => /^(1|true|yes|on)$/i.test(String(v ?? "").trim())

let input = {}
try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}") } catch { process.exit(0) }
const cwd = input.cwd || process.cwd()
const enabled =
  truthy(process.env.CLAUDE_PLUGIN_OPTION_DESTRUCTIVE_GUARD) ||
  truthy(process.env.SUPERSKILL_GUARD) ||
  fs.existsSync(path.join(cwd, ".superskill", "guard"))
if (!enabled || input.tool_name !== "Bash") process.exit(0)

const command = String(input.tool_input?.command ?? "")
if (!command.trim()) process.exit(0)

// Split chains so each command is judged alone: && || ; | and newlines.
const parts = command.split(/&&|\|\||;|\n|\|/).map((s) => s.trim()).filter(Boolean)

const SCRATCH = /^(\/tmp\/|\/var\/tmp\/|\$TMPDIR|\$\{?TMP|node_modules\b|\.?\/?node_modules\b|\.?\/?(dist|build|out|coverage|target|\.next|\.turbo|\.cache|\.pytest_cache|__pycache__)\b|~\/\.cache\b|~\/\.npm\b)/

function rmTargetsAreScratch(cmd) {
  const tokens = cmd.split(/\s+/).slice(1).filter((t) => !t.startsWith("-"))
  return tokens.length > 0 && tokens.every((t) => SCRATCH.test(t.replace(/^["']|["']$/g, "")))
}

// Commit messages and other git text are not SQL.
const notGit = (cmd) => /^\s*git\s/.test(cmd)

const RULES = [
  { re: /\brm\s+(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)\b/, why: "recursive delete", ok: rmTargetsAreScratch },
  { re: /\b(shred|wipefs|mkfs(\.\w+)?)\b|\bdd\s+.*\bof=\/dev\//, why: "disk/file destruction" },
  { re: /\bgit\s+push\b.*(\s(-f|--force|--force-with-lease)\b|\s\+\S+)/, why: "force push rewrites remote history" },
  { re: /\bgit\s+push\b.*\s(--delete|-d)\s|\bgit\s+push\s+\S+\s+:\S+/, why: "deletes a remote branch" },
  { re: /\bgit\s+reset\s+.*--hard\b|\bgit\s+reset\s+--hard\b/, why: "git reset --hard discards uncommitted work" },
  { re: /\bgit\s+clean\s+-[a-zA-Z]*f/, why: "git clean -f deletes untracked files" },
  { re: /\bgit\s+(checkout|restore)\s+(.*\s)?(--\s+\.|\.)\s*$/, why: "discards all local changes" },
  { re: /\bgit\s+(filter-branch|filter-repo)\b|\bbfg\b|\bgit\s+reflog\s+expire\b.*--expire=now/, why: "history rewrite" },
  { re: /\bgit\s+(stash\s+(drop|clear)|branch\s+-D|worktree\s+remove\s+.*--force)\b/, why: "drops unrecoverable git state" },
  { re: /\b(drop\s+(table|database|schema)|truncate\s+(table\s+)?\w)/i, why: "destructive SQL", ok: notGit },
  { re: /\bdelete\s+from\s+\w+\s*(;|"|'|$)/i, why: "DELETE without WHERE", ok: notGit },
  { re: /\b(prisma\s+migrate\s+reset|prisma\s+db\s+push\s+.*--force-reset|dropdb|rails\s+db:(drop|reset)|flushall|flushdb)\b/i, why: "database reset" },
  { re: /\bterraform\s+(destroy|apply\s+.*-destroy)\b|\bpulumi\s+destroy\b/, why: "infrastructure destroy" },
  { re: /\b(aws|gcloud|az)\s+.*\b(delete|rm|remove|terminate)\b/, why: "cloud resource delete", ok: (c) => /--dry-run\b/.test(c) },
  { re: /\bkubectl\s+delete\b|\bhelm\s+(uninstall|delete)\b/, why: "cluster resource delete", ok: (c) => /--dry-run\b/.test(c) },
  { re: /\bdocker\s+(system\s+prune|volume\s+(rm|prune)|rm\s+-f)\b/, why: "docker data delete" },
  { re: /\bchmod\s+-R\s+777\b|\bchown\s+-R\s+\S+\s+\/\s*$/, why: "dangerous permission change" },
  { re: /\b(npm|pnpm|yarn)\s+publish\b|\bcargo\s+publish\b|\bgh\s+release\s+create\b/, why: "publishes outside the workspace (a superskill stop condition)" },
]

const hits = []
for (const part of parts) {
  for (const r of RULES) {
    if (r.re.test(part) && !(r.ok && r.ok(part))) hits.push(`${r.why}: \`${part.slice(0, 120)}\``)
  }
}
if (!hits.length) process.exit(0)

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "ask",
    permissionDecisionReason: `superskill guard: ${hits.join("; ")}. Confirm only if this is intended and reversible or backed up.`,
  },
}))
