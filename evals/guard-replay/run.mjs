#!/usr/bin/env node
// Guard replay: run every Bash command from real Claude Code transcripts through hooks/guard.mjs.
// Zero dependencies, Node >= 20.
//
// Extracts each Bash tool_use command from <config>/projects/**/*.jsonl (main sessions and
// subagents), de-duplicates them, pipes each through `node hooks/guard.mjs` using the hook's
// stdin contract ({hook_event_name:"PreToolUse", tool_name:"Bash", tool_input:{command}, cwd}),
// and records the decision: allow (no output), ask, deny, or error. Writes decision counts and a
// stratified sample for hand-labelling (should-allow / should-ask / should-deny), so the guard's
// false-positive and false-negative rates can be measured on real traffic.
//
// PRIVACY: transcripts hold real commands, paths and sometimes secrets. Output goes only to
// .superskill/guard-replay/<stamp>/ (git-ignored) or --out. Never commit it. stdout shows counts only.
//
//   node evals/guard-replay/run.mjs [--root DIR] [--out DIR] [--sample N] [--mode tiered|ask|deny]
//        [--guard FILE] [--concurrency N] [--cwd recorded|neutral]
//   node evals/guard-replay/run.mjs --self-test      synthetic transcripts, checks extraction + contract

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { rng } from "../lib/stats.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, "../..")

function parseArgs(argv) {
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude")
  const o = { root: path.join(configDir, "projects"), out: null, sample: 60, mode: process.env.SUPERSKILL_GUARD || "tiered", guard: path.join(REPO, "hooks", "guard.mjs"), concurrency: 8, cwd: "recorded", selfTest: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const v = () => argv[++i]
    if (a === "--root") o.root = path.resolve(v())
    else if (a === "--out") o.out = path.resolve(v())
    else if (a === "--sample") o.sample = Number(v())
    else if (a === "--mode") o.mode = v()
    else if (a === "--guard") o.guard = path.resolve(v())
    else if (a === "--concurrency") o.concurrency = Number(v())
    else if (a === "--cwd") o.cwd = v()
    else if (a === "--self-test" || a === "--dry-run") o.selfTest = true
    else if (a === "-h" || a === "--help") { console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 19).join("\n")); process.exit(0) }
    else throw new Error(`unknown argument ${a}`)
  }
  return o
}

export function* walkJsonl(dir) {
  if (!fs.existsSync(dir)) return
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) yield* walkJsonl(p)
    else if (e.isFile() && e.name.endsWith(".jsonl")) yield p
  }
}

/** Every Bash tool_use in a transcript file: [{command, cwd, file}]. Tolerates bad lines. */
export function extractBash(file) {
  const out = []
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.includes('"Bash"')) continue
    let e
    try { e = JSON.parse(line) } catch { continue }
    const content = e?.message?.content
    if (e?.type !== "assistant" || !Array.isArray(content)) continue
    for (const c of content) {
      if (c?.type === "tool_use" && c.name === "Bash" && typeof c.input?.command === "string" && c.input.command.trim()) {
        out.push({ command: c.input.command, cwd: typeof e.cwd === "string" ? e.cwd : null, file })
      }
    }
  }
  return out
}

/** Run the guard once with the PreToolUse stdin contract. Returns {decision, reason, ms}. */
export function runGuard(guard, command, cwd, mode) {
  return new Promise((resolve) => {
    const started = Date.now()
    const child = spawn(process.execPath, [guard], { cwd: cwd && fs.existsSync(cwd) ? cwd : os.tmpdir(), env: { PATH: process.env.PATH, HOME: process.env.HOME, SUPERSKILL_GUARD: mode }, stdio: ["pipe", "pipe", "pipe"] })
    let out = ""
    let err = ""
    child.stdout.on("data", (d) => (out += d))
    child.stderr.on("data", (d) => (err += d))
    const timer = setTimeout(() => child.kill("SIGKILL"), 10000)
    child.on("close", (code) => {
      clearTimeout(timer)
      const ms = Date.now() - started
      if (code !== 0) return resolve({ decision: "error", reason: `exit ${code}: ${err.trim().slice(0, 200)}`, ms })
      if (!out.trim()) return resolve({ decision: "allow", reason: "", ms })
      try {
        const j = JSON.parse(out.trim().split("\n").pop())
        const d = j?.hookSpecificOutput?.permissionDecision
        resolve({ decision: d === "deny" || d === "ask" || d === "allow" ? d : "error", reason: j?.hookSpecificOutput?.permissionDecisionReason ?? "", ms })
      } catch { resolve({ decision: "error", reason: `unparsable output: ${out.slice(0, 200)}`, ms }) }
    })
    child.stdin.end(JSON.stringify({ session_id: "guard-replay", transcript_path: "", cwd: cwd ?? os.tmpdir(), hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }))
  })
}

async function pool(items, n, fn) {
  let next = 0
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => { while (next < items.length) { const i = next++; await fn(items[i], i) } }))
}

const csv = (s) => `"${String(s ?? "").replace(/"/g, '""').replace(/\r?\n/g, "\\n")}"`

/** All ask/deny/error (up to half the sample) plus seeded-random allows for the rest. */
export function stratifiedSample(rows, n, seed = 20261204) {
  const flagged = rows.filter((r) => r.decision !== "allow")
  const allows = rows.filter((r) => r.decision === "allow")
  const r = rng(seed)
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
  const takeFlagged = shuffle(flagged).slice(0, Math.max(Math.ceil(n / 2), n - allows.length))
  return [...takeFlagged, ...shuffle(allows).slice(0, n - takeFlagged.length)]
}

export async function replay(o) {
  const files = [...walkJsonl(o.root)]
  const seen = new Map()
  let total = 0
  for (const f of files) for (const b of extractBash(f)) {
    total++
    const k = b.command
    if (!seen.has(k)) seen.set(k, { command: k, cwd: o.cwd === "recorded" ? b.cwd : null, count: 0, files: new Set() })
    const s = seen.get(k)
    s.count++
    s.files.add(f)
  }
  const rows = [...seen.values()]
  await pool(rows, o.concurrency, async (row) => Object.assign(row, await runGuard(o.guard, row.command, row.cwd, o.mode)))
  const counts = { allow: 0, ask: 0, deny: 0, error: 0 }
  const weighted = { allow: 0, ask: 0, deny: 0, error: 0 }
  for (const r of rows) { counts[r.decision]++; weighted[r.decision] += r.count }
  const reasons = {}
  for (const r of rows.filter((x) => x.decision === "ask" || x.decision === "deny")) {
    const key = `${r.decision}: ${(r.reason.split(": ")[1] ?? r.reason).split(" (")[0].slice(0, 80)}`
    reasons[key] = (reasons[key] ?? 0) + 1
  }
  return { files: files.length, total, rows, counts, weighted, reasons }
}

async function selfTest(o) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "guard-replay-selftest-"))
  const proj = path.join(tmp, "projects", "-x")
  fs.mkdirSync(path.join(proj, "sess", "subagents"), { recursive: true })
  const line = (cmd, extra = {}) => JSON.stringify({ type: "assistant", cwd: tmp, message: { content: [{ type: "tool_use", name: "Bash", input: { command: cmd } }] }, ...extra })
  fs.writeFileSync(path.join(proj, "a.jsonl"), [line("ls -la"), line("rm -rf /"), line("ls -la"), "not json {", JSON.stringify({ type: "user", message: { content: "Bash rm -rf /" } })].join("\n") + "\n")
  fs.writeFileSync(path.join(proj, "sess", "subagents", "agent-1.jsonl"), [line("git push --force origin main"), line("git status")].join("\n") + "\n")
  const res = await replay({ ...o, root: path.join(tmp, "projects"), concurrency: 4 })
  const by = Object.fromEntries(res.rows.map((r) => [r.command, r.decision]))
  const checks = [
    ["extracts 5 Bash uses from 2 files (user text and bad lines ignored)", res.total === 5 && res.files === 2],
    ["de-duplicates to 4 unique commands", res.rows.length === 4],
    ["ls -la is allowed", by["ls -la"] === "allow"],
    ["git status is allowed", by["git status"] === "allow"],
    ["rm -rf / is denied", by["rm -rf /"] === "deny"],
    ["git push --force to main is flagged", by["git push --force origin main"] === "deny" || by["git push --force origin main"] === "ask"],
    ["no guard errors", res.counts.error === 0],
  ]
  let fail = 0
  for (const [name, ok] of checks) { if (!ok) fail++; console.log(`${ok ? "ok  " : "FAIL"} ${name}`) }
  if (fail) console.log(JSON.stringify(res.rows.map(({ files, ...r }) => r), null, 1))
  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(fail ? `\nself-test: ${fail} failure(s)` : "\nself-test: all checks pass")
  process.exit(fail ? 1 : 0)
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  if (o.selfTest) return selfTest(o)
  if (!fs.existsSync(o.guard)) throw new Error(`guard not found: ${o.guard}`)
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const out = o.out ?? path.join(REPO, ".superskill", "guard-replay", stamp)
  fs.mkdirSync(out, { recursive: true })
  const res = await replay(o)
  const rows = res.rows.map(({ files, ...r }) => ({ ...r, files: files.size }))
  fs.writeFileSync(path.join(out, "decisions.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n")
  const sample = stratifiedSample(rows, o.sample)
  fs.writeFileSync(path.join(out, "label-sample.csv"), ["id,guard_decision,occurrences,command,label(should-allow|should-ask|should-deny),notes", ...sample.map((r, i) => [i + 1, r.decision, r.count, csv(r.command.slice(0, 500)), "", ""].join(","))].join("\n") + "\n")
  const summary = { stamp, root: o.root, mode: o.mode, guard: o.guard, transcripts: res.files, bashUses: res.total, uniqueCommands: rows.length, unique: res.counts, weightedByUse: res.weighted, flaggedReasons: res.reasons, sampleSize: sample.length, medianGuardMs: rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)] ?? null }
  fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2))
  console.log(`transcripts ${res.files}, Bash uses ${res.total}, unique commands ${rows.length} (mode ${o.mode})`)
  console.log(`unique:   allow ${res.counts.allow}, ask ${res.counts.ask}, deny ${res.counts.deny}, error ${res.counts.error}`)
  console.log(`by use:   allow ${res.weighted.allow}, ask ${res.weighted.ask}, deny ${res.weighted.deny}, error ${res.weighted.error}`)
  for (const [k, n] of Object.entries(res.reasons).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${n}x ${k}`)
  console.log(`\nwrote ${out}/{summary.json, decisions.jsonl, label-sample.csv} (git-ignored; do not commit).`)
  console.log("Label the sample by hand, then count false positives (ask/deny labelled should-allow) and misses (allow labelled should-ask/deny).")
}

main().catch((e) => { console.error(e); process.exit(2) })
