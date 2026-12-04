#!/usr/bin/env node
// superskill: kanban board for work orders, with dependency and cycle checks.
// Zero dependencies, Node >= 18.

import fs from "node:fs"
import path from "node:path"

const STATUSES = ["todo", "in_progress", "in_review", "blocked", "done"]
const STATUS_ALIASES = { "to_do": "todo", open: "todo", backlog: "todo", doing: "in_progress", wip: "in_progress", review: "in_review", "in_qa": "in_review", complete: "done", completed: "done", closed: "done" }
const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 }

const HELP = `superskill board - kanban view of work orders

Usage:
  node board.mjs [--root <project root>] [--dir <docs dir>] [--json]

Reads <root>/<dir>/work-orders/*.md frontmatter:
  id, title, role, status (todo | in_progress | in_review | done | blocked),
  priority (P0-P3), size, depends_on (flow list [WO-0001, WO-0002] or block list)

Prints the board grouped by status, the "Ready to start" list (todo orders whose
dependencies are all done), and problems: missing dependencies, dependency cycles,
duplicate ids, unknown statuses.

Options:
  --root <path>   Project root (default: current directory)
  --dir <path>    Docs directory relative to root (default: docs/superskill)
  --json          Machine-readable output
  -h, --help      Show this help

Exit codes: 0 ok, 1 missing dependency / cycle / duplicate id, 2 usage error.
`

function fail(msg) {
  console.error(`superskill board: ${msg}`)
  process.exit(2)
}

function parseArgs(argv) {
  const opts = { root: process.cwd(), dir: "docs/superskill", json: false }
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
    else if (key === "--root") opts.root = value()
    else if (key === "--dir") opts.dir = value()
    else if (a === "--json") opts.json = true
    else fail(`Unknown argument: ${a} (see --help)`)
  }
  return opts
}

// ---- tiny YAML-frontmatter parser (scalars, flow lists, block lists) ----

function stripComment(s) {
  // Remove " # comment" outside quotes.
  let q = null
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) { if (c === q) q = null }
    else if (c === '"' || c === "'") q = c
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i)
  }
  return s
}

function unquote(s) {
  s = s.trim()
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) {
    const inner = s.slice(1, -1)
    return s[0] === "'" ? inner.replace(/''/g, "'") : inner.replace(/\\(["\\])/g, "$1")
  }
  return s
}

function scalar(s) {
  const v = unquote(s)
  if (v !== s.trim()) return v // was quoted: keep as string
  if (v === "" || v === "~" || v === "null") return null
  if (v === "true") return true
  if (v === "false") return false
  return v
}

function splitFlow(inner) {
  const out = []
  let cur = ""
  let q = null
  for (const c of inner) {
    if (q) { cur += c; if (c === q) q = null }
    else if (c === '"' || c === "'") { q = c; cur += c }
    else if (c === ",") { out.push(cur); cur = "" }
    else cur += c
  }
  if (cur.trim() !== "") out.push(cur)
  return out.map((x) => scalar(x)).filter((x) => x !== null && x !== "")
}

export function parseFrontmatter(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/)
  if (lines[0]?.trim() !== "---") return { data: {}, hasFrontmatter: false }
  const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l))
  if (end === -1) return { data: {}, hasFrontmatter: false, error: "unterminated frontmatter" }
  const data = {}
  let listKey = null
  for (const raw of lines.slice(1, end)) {
    const line = stripComment(raw).replace(/\s+$/, "")
    if (!line.trim()) continue
    const item = line.match(/^\s*-\s*(.*)$/)
    if (item && listKey) {
      if (!Array.isArray(data[listKey])) data[listKey] = []
      const v = scalar(item[1])
      if (v !== null) data[listKey].push(v)
      continue
    }
    const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/)
    if (!kv) { listKey = null; continue } // nested maps etc.: ignored by this tiny parser
    const [, key, rest] = kv
    const v = rest.trim()
    if (v === "") { data[key] = null; listKey = key; continue }
    listKey = null
    if (v.startsWith("[") && v.endsWith("]")) data[key] = splitFlow(v.slice(1, -1))
    else data[key] = scalar(v)
  }
  return { data, hasFrontmatter: true }
}

// ---- board ----

const opts = parseArgs(process.argv.slice(2))
const root = path.resolve(opts.root)
const woDir = path.resolve(root, opts.dir, "work-orders")
const relDir = path.relative(root, woDir) || "."

const errors = []
const warnings = []
const orders = []

const files = fs.existsSync(woDir)
  ? fs.readdirSync(woDir).filter((f) => f.endsWith(".md") && !/^readme\.md$/i.test(f)).sort()
  : []

for (const file of files) {
  const text = fs.readFileSync(path.join(woDir, file), "utf8")
  const { data, hasFrontmatter, error } = parseFrontmatter(text)
  if (!hasFrontmatter) { warnings.push(`${file}: ${error ?? "no frontmatter"} - skipped`); continue }
  const idFromName = file.match(/^([A-Z]+-\d+)/)?.[1]
  const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim()
  const id = String(data.id ?? idFromName ?? file.replace(/\.md$/, ""))
  let status = String(data.status ?? "todo").trim().toLowerCase().replace(/[\s-]+/g, "_")
  status = STATUS_ALIASES[status] ?? status
  if (!STATUSES.includes(status)) { warnings.push(`${id}: unknown status "${data.status}" (expected ${STATUSES.join(" | ")})`); }
  let deps = data.depends_on ?? data.dependsOn ?? []
  if (!Array.isArray(deps)) deps = String(deps).split(/[,\s]+/).filter(Boolean)
  const priority = data.priority ? String(data.priority).toUpperCase() : null
  if (priority && !(priority in PRIORITY_ORDER)) warnings.push(`${id}: unknown priority "${data.priority}" (expected P0-P3)`)
  orders.push({
    id,
    title: String(data.title ?? heading ?? ""),
    role: data.role ? String(data.role) : null,
    status,
    priority,
    size: data.size ? String(data.size) : null,
    depends_on: deps.map(String),
    file: path.join(relDir, file),
  })
}

const byId = new Map()
for (const o of orders) {
  if (byId.has(o.id)) errors.push({ type: "duplicate-id", id: o.id, message: `Duplicate id ${o.id}: ${byId.get(o.id).file} and ${o.file}` })
  else byId.set(o.id, o)
}

for (const o of orders) {
  for (const d of o.depends_on) {
    if (d === o.id) errors.push({ type: "cycle", cycle: [o.id, o.id], message: `Cycle: ${o.id} depends on itself` })
    else if (!byId.has(d)) errors.push({ type: "missing-dependency", id: o.id, dependency: d, message: `${o.id} depends on ${d}, which does not exist` })
  }
}

// Cycle detection: DFS with white/grey/black colors; each cycle reported once.
const color = new Map()
const seenCycles = new Set()
function dfs(id, stack) {
  color.set(id, 1)
  stack.push(id)
  for (const d of byId.get(id).depends_on) {
    if (!byId.has(d) || d === id) continue
    if (color.get(d) === 1) {
      const cyc = stack.slice(stack.indexOf(d))
      const minIdx = cyc.indexOf([...cyc].sort()[0])
      const norm = [...cyc.slice(minIdx), ...cyc.slice(0, minIdx)]
      const key = norm.join(">")
      if (!seenCycles.has(key)) {
        seenCycles.add(key)
        errors.push({ type: "cycle", cycle: [...norm, norm[0]], message: `Cycle: ${[...norm, norm[0]].join(" -> ")}` })
      }
    } else if (!color.get(d)) dfs(d, stack)
  }
  stack.pop()
  color.set(id, 2)
}
for (const id of byId.keys()) if (!color.get(id)) dfs(id, [])

const sortKey = (a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9) || a.id.localeCompare(b.id, undefined, { numeric: true })
const depState = (d) => (byId.has(d) ? byId.get(d).status : "missing")

const columns = Object.fromEntries(STATUSES.map((s) => [s, []]))
columns.other = []
for (const o of [...orders].sort(sortKey)) (columns[o.status] ?? columns.other).push(o)

for (const o of orders) {
  if (!o.role || !["frontend", "backend", "marketing", "qa", "pm"].includes(o.role)) warnings.push(`${o.id}: role "${o.role ?? ""}" is not one of frontend | backend | marketing | qa`)
  if (["in_progress", "in_review", "done"].includes(o.status)) {
    const open = o.depends_on.filter((d) => byId.has(d) && byId.get(d).status !== "done")
    if (open.length) warnings.push(`${o.id} is ${o.status} but depends on unfinished ${open.join(", ")}`)
  }
}

const ready = columns.todo.filter((o) => o.depends_on.every((d) => depState(d) === "done"))
const waiting = columns.todo.filter((o) => !ready.includes(o)).map((o) => ({ id: o.id, waitingOn: o.depends_on.filter((d) => depState(d) !== "done").map((d) => ({ id: d, status: depState(d) })) }))
const counts = Object.fromEntries(Object.entries(columns).map(([k, v]) => [k, v.length]))
const done = counts.done
const ok = errors.length === 0

if (opts.json) {
  console.log(JSON.stringify({ dir: relDir, total: orders.length, counts, ok, columns, ready: ready.map((o) => o.id), waiting, errors, warnings }, null, 2))
  process.exit(ok ? 0 : 1)
}

console.log(`\nsuperskill board - ${relDir} (${orders.length} work order${orders.length === 1 ? "" : "s"}, ${done} done)`)
if (!fs.existsSync(woDir)) console.log(`  No work-orders folder. Create the workspace with init.mjs, then orders with: new.mjs wo "<title>" --role backend`)
else if (!orders.length) console.log(`  No work orders yet. Create one with: new.mjs wo "<title>" --role backend`)

if (!orders.length) {
  console.log("")
  process.exit(0)
}

const row = (o) => {
  const deps = o.depends_on.length ? `  <- ${o.depends_on.map((d) => `${d}${depState(d) === "done" ? "" : `(${depState(d)})`}`).join(", ")}` : ""
  return `  ${o.id.padEnd(9)} ${(o.priority ?? "-").padEnd(3)} ${(o.size ?? "-").padEnd(3)} ${(o.role ?? "-").padEnd(10)} ${o.title}${deps}`
}
for (const [status, list] of Object.entries(columns)) {
  if (status === "other" && !list.length) continue
  console.log(`\n${status.toUpperCase()} (${list.length})`)
  for (const o of list) console.log(row(o))
}

console.log(`\nReady to start (${ready.length})`)
if (!ready.length) console.log("  (none)")
for (const o of ready) console.log(row(o))

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length})`)
  for (const w of warnings) console.log(`  - ${w}`)
}
if (errors.length) {
  console.log(`\nErrors (${errors.length})`)
  for (const e of errors) console.log(`  x ${e.message}`)
}
console.log("")
process.exit(ok ? 0 : 1)
