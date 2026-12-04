#!/usr/bin/env node
// superskill: work-order board. Reads <docs>/work-orders/*.md frontmatter and prints a kanban,
// the "ready to start" list, and dependency problems (missing ids, cycles, bad fields).
// Usage: node board.mjs [--project dir] [--dir docs/superskill] [--role backend] [--json] [--check]
//   --check  exit 1 when problems are found (for CI)

import fs from "node:fs"
import path from "node:path"
import { parseArgs, findProjectRoot, resolveDocsDir, parseFrontmatter, ROLES, STATUSES } from "./lib.mjs"

const args = parseArgs(process.argv.slice(2), ["project", "dir", "role"])
if (args.flags.help) {
  console.log("Usage: node board.mjs [--project dir] [--dir docs/superskill] [--role <role>] [--json] [--check]")
  process.exit(0)
}
const root = args.flags.project ? path.resolve(String(args.flags.project)) : findProjectRoot()
const docs = resolveDocsDir(root, args.flags.dir)
const woDir = path.join(docs, "work-orders")
const PRIORITY = { P0: 0, P1: 1, P2: 2, P3: 3 }

if (!fs.existsSync(woDir)) {
  const msg = `no work-orders folder at ${path.relative(root, woDir) || woDir} - run init.mjs, then new.mjs wo "<title>" --role <role>`
  if (args.flags.json) console.log(JSON.stringify({ error: msg, orders: [] }, null, 2))
  else console.log(`superskill: ${msg}`)
  process.exit(args.flags.check ? 1 : 0)
}

const problems = []
const orders = []
for (const file of fs.readdirSync(woDir).filter((f) => f.endsWith(".md")).sort()) {
  const fm = parseFrontmatter(fs.readFileSync(path.join(woDir, file), "utf8"))
  if (!fm) { problems.push({ kind: "no-frontmatter", file }); continue }
  const id = fm.id || file.match(/^(WO-\d+)/)?.[1]
  if (!id) { problems.push({ kind: "no-id", file }); continue }
  const deps = Array.isArray(fm.depends_on) ? fm.depends_on : fm.depends_on ? [fm.depends_on] : []
  const o = {
    id, file, title: fm.title || file, role: fm.role || "", status: fm.status || "todo",
    priority: fm.priority || "P2", size: fm.size || "", depends_on: deps,
  }
  if (!ROLES.includes(o.role)) problems.push({ kind: "bad-role", id, detail: `role "${o.role}" not in ${ROLES.join("|")}` })
  if (!STATUSES.includes(o.status)) problems.push({ kind: "bad-status", id, detail: `status "${o.status}" not in ${STATUSES.join("|")}` })
  if (!(o.priority in PRIORITY)) problems.push({ kind: "bad-priority", id, detail: `priority "${o.priority}" not in P0-P3` })
  orders.push(o)
}

// Duplicates and missing dependencies
const byId = new Map()
for (const o of orders) {
  if (byId.has(o.id)) problems.push({ kind: "duplicate-id", id: o.id, detail: `${byId.get(o.id).file} and ${o.file}` })
  else byId.set(o.id, o)
}
for (const o of orders) for (const d of o.depends_on) {
  if (!byId.has(d)) problems.push({ kind: "missing-dependency", id: o.id, detail: `depends on unknown ${d}` })
  if (d === o.id) problems.push({ kind: "self-dependency", id: o.id })
}

// Cycle detection (DFS, colors)
const color = new Map()
const cycles = []
function visit(id, stack) {
  color.set(id, 1)
  stack.push(id)
  for (const d of byId.get(id)?.depends_on ?? []) {
    if (!byId.has(d) || d === id) continue
    if (color.get(d) === 1) cycles.push([...stack.slice(stack.indexOf(d)), d])
    else if (!color.get(d)) visit(d, stack)
  }
  stack.pop()
  color.set(id, 2)
}
for (const id of byId.keys()) if (!color.get(id)) visit(id, [])
for (const c of cycles) problems.push({ kind: "cycle", id: c[0], detail: c.join(" -> ") })
const inCycle = new Set(cycles.flat())

// Ready = todo, every dependency done, not in a cycle. Waiting = todo with open deps.
const isDone = (d) => byId.get(d)?.status === "done"
const sortKey = (a, b) => (PRIORITY[a.priority] ?? 9) - (PRIORITY[b.priority] ?? 9) || a.id.localeCompare(b.id, undefined, { numeric: true })
const roleFilter = args.flags.role ? String(args.flags.role) : null
const visible = orders.filter((o) => !roleFilter || o.role === roleFilter)
const ready = visible.filter((o) => o.status === "todo" && !inCycle.has(o.id) && o.depends_on.every(isDone)).sort(sortKey)
const waiting = visible.filter((o) => o.status === "todo" && !ready.includes(o))
  .map((o) => ({ ...o, waiting_on: o.depends_on.filter((d) => !isDone(d)) }))

const columns = Object.fromEntries(STATUSES.map((s) => [s, visible.filter((o) => o.status === s).sort(sortKey)]))
const counts = Object.fromEntries(STATUSES.map((s) => [s, columns[s].length]))
const total = visible.length
const progress = total ? Math.round((counts.done / total) * 100) : 0

if (args.flags.json) {
  console.log(JSON.stringify({ docsDir: path.relative(root, docs), total, progress, counts, columns, ready: ready.map((o) => o.id), waiting, problems }, null, 2))
} else {
  const line = (o) => `  ${o.id.padEnd(8)} ${o.priority.padEnd(3)} ${(o.size || "-").padEnd(2)} ${o.role.padEnd(9)} ${o.title}${o.depends_on.length ? `  (after ${o.depends_on.join(", ")})` : ""}`
  console.log(`superskill board - ${path.relative(root, woDir) || woDir}${roleFilter ? ` (role: ${roleFilter})` : ""}`)
  console.log(`${total} work orders, ${counts.done} done (${progress}%)\n`)
  for (const s of STATUSES) {
    console.log(`${s.toUpperCase().replace("_", " ")} (${counts[s]})`)
    for (const o of columns[s]) console.log(line(o))
    if (!columns[s].length) console.log("  -")
    console.log()
  }
  console.log(`READY TO START (${ready.length})`)
  for (const o of ready) console.log(line(o))
  if (!ready.length) console.log(total && counts.done === total ? "  everything is done" : "  - nothing unblocked")
  if (waiting.length) {
    console.log(`\nWAITING ON DEPENDENCIES (${waiting.length})`)
    for (const o of waiting) console.log(`  ${o.id.padEnd(8)} waits on ${o.waiting_on.join(", ") || "(cycle)"}`)
  }
  if (problems.length) {
    console.log(`\nPROBLEMS (${problems.length})`)
    for (const p of problems) console.log(`  ${p.kind.padEnd(18)} ${p.id ?? p.file}${p.detail ? `: ${p.detail}` : ""}`)
  }
}
process.exit(args.flags.check && problems.length ? 1 : 0)
