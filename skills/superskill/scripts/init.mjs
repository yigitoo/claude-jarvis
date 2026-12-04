#!/usr/bin/env node
// superskill: create the project workspace. Idempotent - never overwrites.
// Zero dependencies, Node >= 18.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HELP = `superskill init - create the superskill workspace in a project

Usage:
  node init.mjs [--root <project root>] [--dir <docs dir>] [--dry-run] [--json]

Creates (only what is missing; existing files are never overwritten):
  <docs dir>/brief.md                      placeholder product brief
  <docs dir>/{prd,rfc,adr,contracts,work-orders,marketing,releases}/  (kept with .gitkeep)
  .superskill/ledger.md                    git-ignored execution ledger
  .superskill/{reports,reviews}/
  .gitignore                               appends ".superskill/" if not already ignored

Options:
  --root <path>   Project root (default: current directory)
  --dir <path>    Docs directory, relative to root (default: docs/superskill)
  --dry-run       Print what would be created; change nothing
  --json          Machine-readable output
  -h, --help      Show this help
`

function parseArgs(argv) {
  const opts = { root: process.cwd(), dir: "docs/superskill", dryRun: false, json: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => {
      const v = argv[++i]
      if (v === undefined || v.startsWith("--")) fail(`Missing value for ${a}`)
      return v
    }
    if (a === "-h" || a === "--help") { process.stdout.write(HELP); process.exit(0) }
    else if (a === "--root") opts.root = next()
    else if (a.startsWith("--root=")) opts.root = a.slice(7)
    else if (a === "--dir") opts.dir = next()
    else if (a.startsWith("--dir=")) opts.dir = a.slice(6)
    else if (a === "--dry-run") opts.dryRun = true
    else if (a === "--json") opts.json = true
    else fail(`Unknown argument: ${a} (see --help)`)
  }
  return opts
}

function fail(msg) {
  console.error(`superskill init: ${msg}`)
  process.exit(2)
}

const opts = parseArgs(process.argv.slice(2))
const root = path.resolve(opts.root)
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`Project root not found: ${root}`)
const docsDir = path.resolve(root, opts.dir)
const scratchDir = path.join(root, ".superskill")
const today = new Date().toISOString().slice(0, 10)

const BRIEF = `<!-- superskill:placeholder (new.mjs brief may replace this file) -->
# Product brief

> Placeholder created by superskill init on ${today}. The PM fills this in during Intake
> (see the superskill skill: playbooks/pm/intake.md, templates/brief.md).

- **Problem:** <who has what problem, and why it matters now>
- **Users:** <primary user / ICP>
- **Outcome:** <what changes for them when this ships>
- **Approach:** <chosen approach in one or two sentences>
- **Non-goals:** <what we are deliberately not doing>
- **Success metric:** <how we will know it worked>
- **Size:** <XS | S | M | L>
`

const LEDGER = `<!-- superskill:placeholder (new.mjs ledger "<plan title>" replaces this file) -->
# superskill ledger

Execution log for the current plan. Git-ignored. The PM appends one line per event so work
survives context loss: dispatches, reports, review verdicts, rulings, gate decisions.

Format: \`YYYY-MM-DD HH:MM | <WO id or gate> | <event> | <details>\`
Rulings: \`Ruling: <what> - <why> - <cost if wrong>\`

`

const actions = []
const record = (type, p, note) => actions.push({ action: type, path: path.relative(root, p) || ".", ...(note ? { note } : {}) })

function ensureDir(p) {
  if (fs.existsSync(p)) {
    if (!fs.statSync(p).isDirectory()) fail(`Exists but is not a directory: ${p}`)
    record("exists", p)
    return
  }
  record("create-dir", p)
  if (!opts.dryRun) fs.mkdirSync(p, { recursive: true })
}

function ensureFile(p, content) {
  if (fs.existsSync(p)) { record("exists", p); return }
  record("create-file", p)
  if (!opts.dryRun) {
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, content)
  }
}

function keepDir(p) {
  ensureDir(p)
  const entries = fs.existsSync(p) ? fs.readdirSync(p) : []
  if (entries.length === 0) ensureFile(path.join(p, ".gitkeep"), "")
}

// Committed workspace
ensureDir(docsDir)
ensureFile(path.join(docsDir, "brief.md"), BRIEF)
for (const sub of ["prd", "rfc", "adr", "contracts", "work-orders", "marketing", "releases"]) keepDir(path.join(docsDir, sub))

// Git-ignored scratch
ensureDir(scratchDir)
ensureFile(path.join(scratchDir, "ledger.md"), LEDGER)
for (const sub of ["reports", "reviews"]) ensureDir(path.join(scratchDir, sub))

// .gitignore
const gi = path.join(root, ".gitignore")
const giText = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : null
const ignored = giText !== null && giText.split(/\r?\n/).some((l) => /^\/?\.superskill\/?(\*\*?)?$/.test(l.trim()))
if (ignored) record("exists", gi, ".superskill/ already ignored")
else {
  record(giText === null ? "create-file" : "append", gi, "add .superskill/")
  if (!opts.dryRun) {
    const prefix = giText && !giText.endsWith("\n") ? "\n" : ""
    fs.appendFileSync(gi, `${prefix}${giText ? "\n" : ""}# superskill scratch (ledger, reports, reviews)\n.superskill/\n`)
  }
}

const changed = actions.filter((a) => a.action !== "exists")
if (opts.json) {
  console.log(JSON.stringify({ root, docsDir: path.relative(root, docsDir), dryRun: opts.dryRun, changed: changed.length, actions }, null, 2))
} else {
  const verb = opts.dryRun ? "would" : "did"
  console.log(`superskill init${opts.dryRun ? " (dry run)" : ""} - ${root}`)
  if (!changed.length) console.log("  Workspace already complete. Nothing to do.")
  for (const a of changed) console.log(`  ${verb} ${a.action.padEnd(11)} ${a.path}${a.note ? `  (${a.note})` : ""}`)
  if (changed.length && !opts.dryRun) {
    console.log("\nNext: fill in the brief, then create docs with:")
    const newScript = path.join(path.dirname(fileURLToPath(import.meta.url)), "new.mjs")
    const rootArg = (root === process.cwd() ? "" : ` --root "${root}"`) + (opts.dir === "docs/superskill" ? "" : ` --dir "${opts.dir}"`)
    console.log(`  node "${newScript}" prd "<title>"${rootArg}`)
  }
}
