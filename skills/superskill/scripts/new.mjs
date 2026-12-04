#!/usr/bin/env node
// superskill: create a workspace document from a template, with auto IDs.
// Zero dependencies, Node >= 18.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))

// type -> template file, ID prefix (null = no auto ID), output path builder.
// `docs` = docs dir (default docs/superskill), `scratch` = .superskill/ (git-ignored).
const TYPES = {
  brief: { template: "brief.md", out: ({ docs }) => path.join(docs, "brief.md") },
  prd: { template: "prd.md", prefix: "PRD", folder: "prd", out: ({ docs, slug }) => path.join(docs, "prd", `${slug}.md`) },
  rfc: { template: "rfc.md", prefix: "RFC", folder: "rfc", out: ({ docs, id, slug }) => path.join(docs, "rfc", `${id}-${slug}.md`) },
  adr: { template: "adr.md", prefix: "ADR", folder: "adr", out: ({ docs, id, slug }) => path.join(docs, "adr", `${id}-${slug}.md`) },
  wo: { template: "work-order.md", prefix: "WO", folder: "work-orders", out: ({ docs, id, slug }) => path.join(docs, "work-orders", `${id}-${slug}.md`) },
  contract: { template: "api-contract.openapi.yaml", out: ({ docs, slug }) => path.join(docs, "contracts", `${slug}.openapi.yaml`) },
  "test-plan": { template: "test-plan.md", out: ({ docs, slug }) => path.join(docs, "releases", `${slug}-test-plan.md`) },
  "release-notes": { template: "release-notes.md", out: ({ docs, slug }) => path.join(docs, "releases", `${slug}.md`) },
  retro: { template: "retro.md", out: ({ docs, slug }) => path.join(docs, "releases", `${slug}-retro.md`) },
  positioning: { template: "positioning.md", out: ({ docs }) => path.join(docs, "marketing", "positioning.md") },
  "copy-deck": { template: "copy-deck.md", out: ({ docs, slug }) => path.join(docs, "marketing", `copy-deck-${slug}.md`) },
  launch: { template: "launch-plan.md", out: ({ docs, slug }) => path.join(docs, "marketing", `launch-${slug}.md`) },
  report: { template: "report.md", out: ({ scratch, id, slug }) => path.join(scratch, "reports", `${id || slug}.md`) },
  ledger: { template: "ledger.md", out: ({ scratch }) => path.join(scratch, "ledger.md") },
  status: { template: "status-report.md", out: ({ scratch, date, slug }) => path.join(scratch, "reports", `status-${date}-${slug}.md`) },
}
const ALIASES = { "work-order": "wo", workorder: "wo", "launch-plan": "launch", "status-report": "status", "api-contract": "contract", openapi: "contract", "release": "release-notes", testplan: "test-plan", copy: "copy-deck" }
const ROLES = ["frontend", "backend", "marketing", "qa", "pm"]

const HELP = `superskill new - create a document from a superskill template

Usage:
  node new.mjs <type> "<title>" [options]

Types (output path relative to the project root, default docs dir docs/superskill):
  brief           docs/superskill/brief.md
  prd             docs/superskill/prd/<slug>.md                    (id PRD-0001...)
  rfc             docs/superskill/rfc/RFC-0001-<slug>.md
  adr             docs/superskill/adr/ADR-0001-<slug>.md
  wo              docs/superskill/work-orders/WO-0001-<slug>.md     (use --role)
  contract        docs/superskill/contracts/<slug>.openapi.yaml
  test-plan       docs/superskill/releases/<slug>-test-plan.md
  release-notes   docs/superskill/releases/<slug>.md
  retro           docs/superskill/releases/<slug>-retro.md
  positioning     docs/superskill/marketing/positioning.md
  copy-deck       docs/superskill/marketing/copy-deck-<slug>.md
  launch          docs/superskill/marketing/launch-<slug>.md
  report          .superskill/reports/<WO id>.md                      (git-ignored; pass --id WO-0003, else <slug>.md)
  status          .superskill/reports/status-<date>-<slug>.md        (git-ignored)
  ledger          .superskill/ledger.md                              (git-ignored; replaces the init placeholder)

Options:
  --role <role>       frontend | backend | marketing | qa | pm  (fills {{ROLE}}; default: wo -> TBD, others -> pm)
  --id <ID>           Use this ID instead of the auto ID (e.g. --id WO-0007, or the WO a report is for)
  --dir <path>        Docs directory relative to root (default: docs/superskill)
  --root <path>       Project root (default: current directory)
  --templates <path>  Templates directory (default: ../templates next to this script)
  --force             Overwrite an existing file
  --dry-run           Print the path and ID; write nothing
  --json              Machine-readable output
  -h, --help          Show this help

Placeholders substituted in templates: {{TITLE}} {{ID}} {{DATE}} {{ROLE}} {{SLUG}}
`

function fail(msg, code = 2) {
  console.error(`superskill new: ${msg}`)
  process.exit(code)
}

function parseArgs(argv) {
  const opts = { root: process.cwd(), dir: "docs/superskill", templates: path.resolve(SCRIPT_DIR, "..", "templates"), force: false, dryRun: false, json: false, role: null, id: null }
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const eq = a.indexOf("=")
    const key = a.startsWith("--") && eq > 0 ? a.slice(0, eq) : a
    const inline = a.startsWith("--") && eq > 0 ? a.slice(eq + 1) : undefined
    const value = () => {
      if (inline !== undefined) return inline
      const v = argv[++i]
      if (v === undefined || v.startsWith("--")) fail(`Missing value for ${key}`)
      return v
    }
    if (a === "-h" || a === "--help") { process.stdout.write(HELP); process.exit(0) }
    else if (key === "--role") opts.role = value()
    else if (key === "--id") opts.id = value()
    else if (key === "--dir") opts.dir = value()
    else if (key === "--root") opts.root = value()
    else if (key === "--templates") opts.templates = path.resolve(value())
    else if (a === "--force") opts.force = true
    else if (a === "--dry-run") opts.dryRun = true
    else if (a === "--json") opts.json = true
    else if (a.startsWith("--")) fail(`Unknown option: ${a} (see --help)`)
    else positional.push(a)
  }
  return { opts, positional }
}

function slugify(title) {
  const s = String(title)
    .replace(/\u0131/g, "i").replace(/\u0130/g, "I").replace(/\u00df/g, "ss").replace(/[\u00e6\u00c6]/g, "ae").replace(/[\u00f8\u00d8]/g, "o")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return (s.slice(0, 60).replace(/-+$/, "")) || "untitled"
}

// Highest existing number for PREFIX-NNNN in a folder: file names plus the first lines of each file.
function nextId(dir, prefix) {
  let max = 0
  const re = new RegExp(`\\b${prefix}-(\\d{1,6})\\b`, "g")
  const scan = (text) => { for (const m of text.matchAll(re)) max = Math.max(max, Number(m[1])) }
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      scan(name)
      const p = path.join(dir, name)
      try {
        if (fs.statSync(p).isFile() && /\.(md|ya?ml)$/i.test(name)) {
          // Only `id:` lines and headings near the top, so references such as
          // `depends_on: [WO-0009]` don't inflate the next number.
          const head = fs.readFileSync(p, "utf8").split(/\r?\n/).slice(0, 30)
          for (const line of head) if (/^\s*(id|ID)\s*:/.test(line) || /^#\s/.test(line)) scan(line)
        }
      } catch { /* unreadable entry: ignore */ }
    }
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`
}

const { opts, positional } = parseArgs(process.argv.slice(2))
if (positional.length < 1) { process.stdout.write(HELP); process.exit(2) }
const rawType = positional[0].toLowerCase()
const type = ALIASES[rawType] ?? rawType
const spec = TYPES[type]
if (!spec) fail(`Unknown type "${positional[0]}". Types: ${Object.keys(TYPES).join(", ")}`)
const title = positional.slice(1).join(" ").trim()
if (!title) fail(`Missing title. Example: node new.mjs ${type} "Checkout flow"`)
if (opts.role && !ROLES.includes(opts.role)) fail(`Unknown role "${opts.role}". Roles: ${ROLES.join(", ")}`)

const root = path.resolve(opts.root)
if (!fs.existsSync(root)) fail(`Project root not found: ${root}`)
const docs = path.resolve(root, opts.dir)
const scratch = path.join(root, ".superskill")
const date = new Date().toISOString().slice(0, 10)
const slug = slugify(title)
const id = opts.id ?? (spec.prefix ? nextId(path.join(docs, spec.folder), spec.prefix) : "")
const role = opts.role ?? (type === "wo" ? "TBD" : "pm")

const templatePath = path.join(opts.templates, spec.template)
if (!fs.existsSync(templatePath)) fail(`Template not found: ${templatePath}\nIs the superskill skill installed completely? (pass --templates <dir> to override)`, 1)

const outPath = spec.out({ docs, scratch, id, slug, date })
const rel = path.relative(root, outPath)
const isPlaceholder = (p) => (fs.readFileSync(p, "utf8").split(/\r?\n/, 1)[0] ?? "").includes("superskill:placeholder")
if (fs.existsSync(outPath) && !opts.force && !isPlaceholder(outPath)) fail(`${rel} already exists (use --force to overwrite)`, 1)

const values = { TITLE: title, ID: id || slug, DATE: date, ROLE: role, SLUG: slug }
// Inside YAML quotes ("{{TITLE}}" / '{{TITLE}}') escape the value so the frontmatter stays valid;
// elsewhere (headings, prose) substitute it verbatim.
const content = fs.readFileSync(templatePath, "utf8")
  .replace(/"\{\{(TITLE|ID|DATE|ROLE|SLUG)\}\}"/g, (_, k) => `"${values[k].replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)
  .replace(/'\{\{(TITLE|ID|DATE|ROLE|SLUG)\}\}'/g, (_, k) => `'${values[k].replace(/'/g, "''")}'`)
  .replace(/\{\{(TITLE|ID|DATE|ROLE|SLUG)\}\}/g, (_, k) => values[k])

if (!opts.dryRun) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, content)
}

const warnings = []
if (type === "wo" && !opts.role) warnings.push("No --role given: set `role:` in the frontmatter (frontend | backend | marketing | qa).")
if (!fs.existsSync(docs)) warnings.push(`Workspace ${path.relative(root, docs)} did not exist; run init.mjs to create the full layout.`)

if (opts.json) {
  console.log(JSON.stringify({ type, id: id || null, title, slug, role, path: rel, absolutePath: outPath, template: templatePath, dryRun: opts.dryRun, warnings }, null, 2))
} else {
  console.log(`${opts.dryRun ? "Would create" : "Created"} ${rel}${id ? `  (${id})` : ""}`)
  for (const w of warnings) console.error(`  note: ${w}`)
}
