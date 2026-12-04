#!/usr/bin/env node
// superskill: create a document from a template, with auto-numbered IDs. No dependencies.
// Usage: node new.mjs <type> "<title>" [--role frontend|backend|marketing|qa] [--wo WO-0001]
//                     [--project dir] [--dir docs/superskill] [--force] [--print]
// Run `node new.mjs --help` for the list of types.

import fs from "node:fs"
import path from "node:path"
import { parseArgs, die, today, slugify, findProjectRoot, resolveDocsDir, TEMPLATES_DIR, SCRATCH, ROLES, fill } from "./lib.mjs"

// type -> template, where it goes (D = docs dir, S = scratch dir), ID prefix
const TYPES = {
  brief:        { tpl: "brief.md",                  dest: (v) => ["D", "brief.md"] },
  prd:          { tpl: "prd.md",                    dest: (v) => ["D", `prd/${v.slug}.md`] },
  rfc:          { tpl: "rfc.md",                    dest: (v) => ["D", `rfc/${v.id}-${v.slug}.md`], prefix: "RFC", dir: "rfc" },
  adr:          { tpl: "adr.md",                    dest: (v) => ["D", `adr/${v.id}-${v.slug}.md`], prefix: "ADR", dir: "adr" },
  wo:           { tpl: "work-order.md",             dest: (v) => ["D", `work-orders/${v.id}-${v.slug}.md`], prefix: "WO", dir: "work-orders", needsRole: true },
  contract:     { tpl: "api-contract.openapi.yaml", dest: (v) => ["D", `contracts/${v.slug}.openapi.yaml`] },
  "test-plan":  { tpl: "test-plan.md",              dest: (v) => ["D", `prd/${v.slug}.test-plan.md`] },
  release:      { tpl: "release-notes.md",          dest: (v) => ["D", `releases/${v.slug}.md`] },
  retro:        { tpl: "retro.md",                  dest: (v) => ["D", `releases/retro-${v.date}-${v.slug}.md`] },
  launch:       { tpl: "launch-plan.md",            dest: (v) => ["D", `marketing/launch-${v.slug}.md`] },
  positioning:  { tpl: "positioning.md",            dest: (v) => ["D", "marketing/positioning.md"] },
  copy:         { tpl: "copy-deck.md",              dest: (v) => ["D", `marketing/copy-deck-${v.slug}.md`] },
  report:       { tpl: "report.md",                 dest: (v) => ["S", `reports/${v.id || v.slug}.md`] },
  pr:           { tpl: "pr-body.md",                dest: (v) => ["S", `pr-${v.slug}.md`] },
  status:       { tpl: "status-report.md",          dest: (v) => ["S", `status-${v.date}.md`] },
  ledger:       { tpl: "ledger.md",                 dest: (v) => ["S", "ledger.md"] },
}
const ALIASES = { "work-order": "wo", workorder: "wo", "api-contract": "contract", openapi: "contract", "copy-deck": "copy", "release-notes": "release", "launch-plan": "launch", "status-report": "status", "pr-body": "pr", testplan: "test-plan" }

function usage(code = 0) {
  console.log(`Usage: node new.mjs <type> "<title>" [options]

Types:
${Object.entries(TYPES).map(([k, t]) => `  ${k.padEnd(12)} ${t.tpl.padEnd(26)} -> ${t.dest({ id: t.prefix ? `${t.prefix}-0001` : "", slug: "<slug>", date: "<date>" }).join(":").replace(/^D:/, "<docs>/").replace(/^S:/, `${SCRATCH}/`)}`).join("\n")}

Options:
  --role <r>       frontend | backend | marketing | qa   (required for wo)
  --wo <id>        work order a report belongs to (report type), e.g. WO-0003
  --project <dir>  project root (default: nearest folder with .git or a workspace)
  --dir <path>     docs dir relative to the project (default: from init, else docs/superskill)
  --force          overwrite an existing file
  --print          print the result to stdout instead of writing`)
  process.exit(code)
}

const args = parseArgs(process.argv.slice(2), ["role", "wo", "project", "dir"])
if (args.flags.help || args._.length === 0) usage(args._.length === 0 && !args.flags.help ? 1 : 0)
const typeName = ALIASES[args._[0]] ?? args._[0]
const type = TYPES[typeName]
if (!type) die(`unknown type "${args._[0]}". Types: ${Object.keys(TYPES).join(", ")}`)
const title = args._.slice(1).join(" ").trim()
if (!title) die(`a title is required: node new.mjs ${typeName} "<title>"`)

const role = args.flags.role ? String(args.flags.role) : ""
if (role && !ROLES.includes(role)) die(`--role must be one of ${ROLES.join(", ")}`)
if (type.needsRole && !role) die(`work orders need --role (${ROLES.join(" | ")})`)

const root = args.flags.project ? path.resolve(String(args.flags.project)) : findProjectRoot()
const docs = resolveDocsDir(root, args.flags.dir)
const scratch = path.join(root, SCRATCH)

// Next ID = highest existing PREFIX-NNNN in that folder + 1.
function nextId(prefix, dir) {
  const re = new RegExp(`^${prefix}-(\\d+)`)
  let max = 0
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
    const m = f.match(re)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`
}

let id = ""
if (type.prefix) id = nextId(type.prefix, path.join(docs, type.dir))
if (typeName === "report") {
  id = args.flags.wo ? String(args.flags.wo).toUpperCase() : (title.match(/\bWO-\d+\b/i)?.[0].toUpperCase() ?? "")
}

const vars = { id, title, slug: slugify(title), date: today(), role }
const [base, rel] = type.dest(vars)
const target = path.join(base === "D" ? docs : scratch, rel)
const content = fill(fs.readFileSync(path.join(TEMPLATES_DIR, type.tpl), "utf8"), vars)

if (args.flags.print) {
  process.stdout.write(content)
  process.exit(0)
}
if (fs.existsSync(target) && !args.flags.force) die(`${path.relative(root, target)} already exists (use --force to overwrite)`)
const hadWorkspace = fs.existsSync(docs)
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, content)
console.log(path.relative(process.cwd(), target) || target)
if (!hadWorkspace) console.error(`superskill: note - no workspace at ${path.relative(root, docs)}; run init.mjs to create the full layout`)
