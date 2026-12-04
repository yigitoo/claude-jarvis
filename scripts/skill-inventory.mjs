#!/usr/bin/env node
// Skill inventory: what each skill costs in context and what evidence it has. Zero dependencies.
//
//   node scripts/skill-inventory.mjs            write docs/skill-evals/inventory.md
//   node scripts/skill-inventory.mjs --stdout   print it instead
//   node scripts/skill-inventory.mjs --check    validate docs/skill-evals/evidence.json, exit 1 on problems
//
// Per skill: always-on bytes (the frontmatter name + description, which the harness lists in every
// session), SKILL.md bytes (loaded on every invocation), other files in the skill folder (read on
// demand), approximate tokens (bytes / 4, an offline estimate, roughly +-30% for English prose and
// worse for Turkish or code), which triggering cases cover it, and its evidence status from the
// hand-kept ledger docs/skill-evals/evidence.json:
//   untested | tested-helps | tested-no-effect | cut
// Policy (docs/skill-evals/README.md): keep, fix or cut by evidence.

import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SKILLS = path.join(ROOT, "skills")
const LEDGER = path.join(ROOT, "docs", "skill-evals", "evidence.json")
const OUT = path.join(ROOT, "docs", "skill-evals", "inventory.md")
const CASES = path.join(ROOT, "tests", "skill-triggering", "cases.json")
const STATUSES = ["untested", "tested-helps", "tested-no-effect", "cut"]
const BYTES_PER_TOKEN = 4

const tok = (b) => Math.round(b / BYTES_PER_TOKEN)
const fmt = (n) => n.toLocaleString("en-US")

function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text)
  const fm = {}
  if (m) for (const line of m[1].split("\n")) { const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line); if (kv) fm[kv[1]] = kv[2].replace(/^["']|["']$/g, "") }
  return fm
}

function dirBytes(dir, skip) {
  let n = 0
  let files = 0
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (p === skip) continue
    if (e.isDirectory()) { const r = dirBytes(p, skip); n += r.bytes; files += r.files }
    else if (e.isFile()) { n += fs.statSync(p).size; files++ }
  }
  return { bytes: n, files }
}

function sessionStartBytes() {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, "hooks", "session-start.mjs")], { input: "{}", stdio: ["pipe", "pipe", "ignore"], timeout: 5000 }).toString()
    const ctx = JSON.parse(out)?.hookSpecificOutput?.additionalContext ?? out
    return Buffer.byteLength(ctx)
  } catch { return null }
}

function triggerCoverage() {
  const map = {}
  try {
    for (const c of JSON.parse(fs.readFileSync(CASES, "utf8")).cases) {
      for (const s of c.expect ?? []) (map[s] ??= []).push(c.id)
      for (const s of c.forbid ?? []) (map[s] ??= []).push(`not:${c.id}`)
    }
  } catch { /* no cases file */ }
  return map
}

export function collect() {
  const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : { skills: {} }
  const cover = triggerCoverage()
  const rows = []
  for (const name of fs.readdirSync(SKILLS).sort()) {
    const file = path.join(SKILLS, name, "SKILL.md")
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, "utf8")
    const fm = frontmatter(text)
    const alwaysOn = Buffer.byteLength(`${fm.name ?? name}: ${fm.description ?? ""}`)
    const skillBytes = Buffer.byteLength(text)
    const extra = dirBytes(path.join(SKILLS, name), file)
    const ev = ledger.skills?.[name] ?? {}
    rows.push({ name, alwaysOn, skillBytes, extraBytes: extra.bytes, extraFiles: extra.files, status: ev.status ?? "untested", evidence: ev.evidence ?? null, plan: ev.plan ?? null, triggers: cover[name] ?? [] })
  }
  return { rows, ledger }
}

export function check({ rows, ledger }) {
  const problems = []
  const names = new Set(rows.map((r) => r.name))
  for (const [name, ev] of Object.entries(ledger.skills ?? {})) {
    if (!names.has(name)) problems.push(`evidence.json names "${name}", which has no skills/${name}/SKILL.md`)
    if (ev.status && !STATUSES.includes(ev.status)) problems.push(`${name}: status "${ev.status}" is not one of ${STATUSES.join(", ")}`)
    if (ev.status && ev.status !== "untested" && !ev.evidence) problems.push(`${name}: status ${ev.status} needs an "evidence" link to a results file`)
    if (ev.evidence && !/^https?:/.test(ev.evidence) && !fs.existsSync(path.join(ROOT, ev.evidence.split("#")[0]))) problems.push(`${name}: evidence file ${ev.evidence} does not exist`)
  }
  return problems
}

function render({ rows }) {
  const ss = sessionStartBytes()
  const totalAlways = rows.reduce((a, r) => a + r.alwaysOn, 0)
  const counts = Object.fromEntries(STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]))
  let sha = "unknown"
  try { sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() } catch { /* not a checkout */ }
  const L = []
  L.push("# superskill inventory: every skill, its context cost and its evidence")
  L.push("")
  L.push(`Generated by \`node scripts/skill-inventory.mjs\` from \`skills/*/SKILL.md\` and the hand-kept ledger [evidence.json](evidence.json), at commit ${sha} (working tree, ${new Date().toISOString().slice(0, 10)}). Rerun it after any skill change; \`--check\` validates the ledger.`)
  L.push("")
  L.push(`Token counts are offline estimates (bytes / ${BYTES_PER_TOKEN}), not billed tokens: roughly +-30% for English prose, worse for code and non-English text.`)
  L.push("")
  L.push("| Status | Skills |")
  L.push("|---|---|")
  for (const s of STATUSES) L.push(`| ${s} | ${counts[s]} |`)
  L.push("")
  L.push("## Always-on load (every session, before any skill is invoked)")
  L.push("")
  L.push(`- Skill listing (name + description of all ${rows.length} skills): ${fmt(totalAlways)} bytes, about ${fmt(tok(totalAlways))} tokens.`)
  L.push(ss === null ? "- SessionStart hook injection: could not be measured (hooks/session-start.mjs did not run)." : `- SessionStart hook injection (the router, \`hooks/session-start.mjs\`): ${fmt(ss)} bytes, about ${fmt(tok(ss))} tokens.`)
  if (ss !== null) L.push(`- Total always-on: about ${fmt(tok(totalAlways + ss))} tokens per session.`)
  L.push("")
  L.push("## Skills by load per invocation")
  L.push("")
  L.push("Always-on = the description the harness lists every session. SKILL.md = loaded on every invocation. Other files = references, prompts, templates and scripts in the skill folder, read on demand.")
  L.push("")
  L.push("| Rank | Skill | Always-on bytes | SKILL.md bytes | SKILL.md tokens (approx) | Other files (bytes, count) | Triggering cases | Status | Evidence or plan |")
  L.push("|---|---|---|---|---|---|---|---|---|")
  ;[...rows].sort((a, b) => b.skillBytes - a.skillBytes).forEach((r, i) => {
    const ev = r.evidence ? `[results](${path.relative(path.join(ROOT, "docs", "skill-evals"), path.join(ROOT, r.evidence))})` : r.plan ? `plan: ${r.plan}` : "plan: none"
    L.push(`| ${i + 1} | ${r.name} | ${fmt(r.alwaysOn)} | ${fmt(r.skillBytes)} | ${fmt(tok(r.skillBytes))} | ${fmt(r.extraBytes)} (${r.extraFiles}) | ${r.triggers.join(", ") || "-"} | ${r.status} | ${ev} |`)
  })
  L.push("")
  L.push("A triggering case shows that a prompt reaches the skill; it is not evidence that the skill helps. Only a preregistered comparison against the plain model (like [the review eval](../../evals/review-planted/prereg.md)) can move a status off `untested`.")
  L.push("")
  return L.join("\n")
}

function main() {
  const argv = process.argv.slice(2)
  const data = collect()
  const problems = check(data)
  if (argv.includes("--check")) {
    for (const p of problems) console.error(`inventory: ${p}`)
    console.log(problems.length ? `inventory check: ${problems.length} problem(s)` : `inventory check: ok (${data.rows.length} skills)`)
    process.exit(problems.length ? 1 : 0)
  }
  for (const p of problems) console.error(`warning: ${p}`)
  const md = render(data)
  if (argv.includes("--stdout")) process.stdout.write(md)
  else { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, md); console.log(`wrote ${path.relative(ROOT, OUT)} (${data.rows.length} skills)`) }
}

main()
