#!/usr/bin/env node
// superskill: create the product workspace in a project. Idempotent, no dependencies.
// Usage: node init.mjs [projectDir] [--dir docs/superskill] [--dry-run] [--json]
//
// Creates (never overwrites):
//   <docs>/            README.md + brief.md + prd/ rfc/ adr/ contracts/ work-orders/ marketing/ releases/
//   .superskill/       ledger.md, reports/, reviews/, config.json   (scratch, git-ignored)
//   .gitignore         gets a ".superskill/" line if it is missing

import fs from "node:fs"
import path from "node:path"
import { parseArgs, die, today, findProjectRoot, DEFAULT_DOCS, SCRATCH, DOC_DIRS, TEMPLATES_DIR, SKILL_DIR, fill } from "./lib.mjs"

const args = parseArgs(process.argv.slice(2), ["dir"])
if (args.flags.help) {
  console.log("Usage: node init.mjs [projectDir] [--dir docs/superskill] [--dry-run] [--json]")
  process.exit(0)
}
const dry = Boolean(args.flags["dry-run"])
const root = args._[0] ? path.resolve(args._[0]) : findProjectRoot()
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) die(`not a directory: ${root}`)

const docsRel = String(args.flags.dir ?? DEFAULT_DOCS).replace(/\/+$/, "")
const docs = path.resolve(root, docsRel)
if (!docs.startsWith(root)) die(`--dir must stay inside the project: ${docsRel}`)
const scratch = path.join(root, SCRATCH)
const actions = []

const mkdir = (dir) => {
  if (fs.existsSync(dir)) return
  actions.push({ action: "mkdir", path: path.relative(root, dir) })
  if (!dry) fs.mkdirSync(dir, { recursive: true })
}
const writeOnce = (file, content) => {
  if (fs.existsSync(file)) return
  actions.push({ action: "create", path: path.relative(root, file) })
  if (!dry) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
}
const fromTemplate = (name, vars) => fill(fs.readFileSync(path.join(TEMPLATES_DIR, name), "utf8"), { date: today(), id: "", slug: "", role: "", ...vars })

// 1. Committed workspace
mkdir(docs)
for (const d of DOC_DIRS) {
  mkdir(path.join(docs, d))
  writeOnce(path.join(docs, d, ".gitkeep"), "")
}
writeOnce(path.join(docs, "README.md"), `# Product workspace (superskill)

This folder is the product's source of truth. Agents and humans read it before building.

| Path | What lives here |
|---|---|
| \`brief.md\` | One-page brief: problem, users, why now, size |
| \`prd/\` | Product requirement documents (one per feature or product) |
| \`rfc/\` \`adr/\` | Design proposals and architecture decision records |
| \`contracts/\` | API contracts (OpenAPI), event schemas - frozen at Gate B |
| \`work-orders/\` | WO-xxxx files: the PM's orders to frontend, backend, marketing, QA |
| \`marketing/\` | Positioning, copy decks, launch plans |
| \`releases/\` | Release notes and retros |

Scratch state (ledger, agent reports, review packages) lives in \`${SCRATCH}/\` and is git-ignored.
Board: \`node <skill-dir>/scripts/board.mjs\`. New doc: \`node <skill-dir>/scripts/new.mjs <type> "<title>"\`.
`)
writeOnce(path.join(docs, "brief.md"), fromTemplate("brief.md", { title: path.basename(root) }))

// 2. Scratch
mkdir(scratch)
mkdir(path.join(scratch, "reports"))
mkdir(path.join(scratch, "reviews"))
writeOnce(path.join(scratch, "ledger.md"), fromTemplate("ledger.md", { title: `${path.basename(root)} ledger` }))
const cfgPath = path.join(scratch, "config.json")
const cfg = { docsDir: path.relative(root, docs) || "." }
let oldCfg = null
try { oldCfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) } catch {}
if (!oldCfg || oldCfg.docsDir !== cfg.docsDir) {
  actions.push({ action: oldCfg ? "update" : "create", path: path.relative(root, cfgPath) })
  if (!dry) fs.writeFileSync(cfgPath, JSON.stringify({ ...(oldCfg ?? {}), ...cfg }, null, 2) + "\n")
}

// 3. .gitignore
const gi = path.join(root, ".gitignore")
const giText = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : ""
const ignored = giText.split(/\r?\n/).some((l) => [SCRATCH, `${SCRATCH}/`, `/${SCRATCH}`, `/${SCRATCH}/`].includes(l.trim()))
if (!ignored) {
  actions.push({ action: giText ? "append" : "create", path: ".gitignore" })
  if (!dry) fs.writeFileSync(gi, giText + (giText && !giText.endsWith("\n") ? "\n" : "") + `\n# superskill scratch (ledger, reports, reviews)\n${SCRATCH}/\n`)
}

if (args.flags.json) {
  console.log(JSON.stringify({ root, docsDir: path.relative(root, docs), dryRun: dry, actions }, null, 2))
} else {
  const verb = dry ? "would" : "did"
  console.log(`superskill workspace in ${root}${dry ? " (dry run)" : ""}`)
  if (!actions.length) console.log("  already set up - nothing to do")
  for (const a of actions) console.log(`  ${verb} ${a.action.padEnd(6)} ${a.path}`)
  console.log(`\nNext: fill ${path.relative(root, path.join(docs, "brief.md"))}, then: node "${path.join(SKILL_DIR, "scripts", "new.mjs")}" prd "<title>"`)
}
