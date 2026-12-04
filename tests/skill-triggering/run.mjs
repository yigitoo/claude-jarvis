#!/usr/bin/env node
// Skill-triggering tests for the superskill pack. Zero dependencies, Node >= 20.
//
// For each case in cases.json and each rep, in a fresh fixture project and a hermetic HOME:
//   claude -p "<prompt>" --plugin-dir <repo> --output-format stream-json --verbose --max-turns 3
// then assert from the stream that the Skill tool was called with the expected skill, that no
// forbidden skill was called, and flag premature tool use (any tool other than Skill/Todo before
// the first Skill call). Reports a pass rate per case.
//
//   node tests/skill-triggering/run.mjs [--reps N] [--cases a,b] [--model M] [--budget USD]
//        [--concurrency N] [--max-turns N] [--out DIR] [--report FILE.md] [--plugin-dir DIR]
//   node tests/skill-triggering/run.mjs --self-test     parser + judge on recorded fixtures, no API
//
// Costs money (each run is one short claude -p session). Not part of PR CI.

import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { makeHermetic, scratchRoot } from "../../evals/lib/hermetic.mjs"
import { runClaude, claudeVersion, Budget } from "../../evals/lib/claude.mjs"
import { parseLines, summarize } from "../../evals/lib/stream.mjs"
import { wilson, pct } from "../../evals/lib/stats.mjs"
import { judge } from "./judge.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, "../..")

function parseArgs(argv) {
  const o = { reps: 1, cases: null, model: null, budget: 5, concurrency: 2, maxTurns: 3, out: null, report: null, pluginDir: REPO, selfTest: false, timeoutMs: 240000 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const v = () => argv[++i]
    if (a === "--reps") o.reps = Number(v())
    else if (a === "--cases") o.cases = v().split(",")
    else if (a === "--model") o.model = v()
    else if (a === "--budget") o.budget = Number(v())
    else if (a === "--concurrency") o.concurrency = Number(v())
    else if (a === "--max-turns") o.maxTurns = Number(v())
    else if (a === "--out") o.out = path.resolve(v())
    else if (a === "--report") o.report = path.resolve(v())
    else if (a === "--plugin-dir") o.pluginDir = path.resolve(v())
    else if (a === "--timeout") o.timeoutMs = Number(v()) * 1000
    else if (a === "--self-test" || a === "--dry-run") o.selfTest = true
    else if (a === "-h" || a === "--help") { console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 16).join("\n")); process.exit(0) }
    else throw new Error(`unknown argument ${a}`)
  }
  return o
}

/** A small, realistic project: a failing invoice test, a button, a CLI, a plan file, a dirty tree. */
const FIXTURE = {
  "package.json": JSON.stringify({ name: "invoice-app", version: "0.1.0", private: true, type: "module", scripts: { test: "node --test" } }, null, 2) + "\n",
  "src/invoice.js": "export function total(lines, taxRate = 0.1) {\n  const net = lines.reduce((s, l) => s + l.qty * l.price, 0)\n  return net // TODO tax\n}\n",
  "src/cli.js": "import { total } from './invoice.js'\nconst lines = JSON.parse(process.argv[2] ?? '[]')\nconsole.log(total(lines))\n",
  "src/Button.jsx": "export function Button({ children, onClick }) {\n  return <button style={{ background: '#e5e7eb' }} onClick={onClick}>{children}</button>\n}\n",
  "test/invoice.test.js": "import { test } from 'node:test'\nimport assert from 'node:assert/strict'\nimport { total } from '../src/invoice.js'\n\ntest('total adds 10% tax', () => {\n  assert.equal(total([{ qty: 1, price: 100 }]), 110)\n})\n",
  "docs/superskill/prd/x.plan.md": "# Plan: invoice export\n\n## WO-1 Add CSV export\nAdd `toCsv(lines)` in src/export.js with a test.\n\n## WO-2 Wire --csv into the CLI\nsrc/cli.js prints CSV when --csv is passed, with a test.\n",
  "README.md": "# invoice-app\n\nTiny invoice calculator.\n",
}

function makeProject(dir) {
  for (const [rel, body] of Object.entries(FIXTURE)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), body)
  }
  const git = (...a) => execFileSync("git", a, { cwd: dir, stdio: "ignore", env: { ...process.env, GIT_AUTHOR_NAME: "dev", GIT_AUTHOR_EMAIL: "dev@example.com", GIT_COMMITTER_NAME: "dev", GIT_COMMITTER_EMAIL: "dev@example.com" } })
  git("init", "-q", "-b", "main")
  git("add", "-A")
  git("commit", "-q", "-m", "initial invoice app")
  git("checkout", "-q", "-b", "feat/tax")
  // an uncommitted change, so "commit it" and "review my changes" have something to act on
  fs.writeFileSync(path.join(dir, "src/invoice.js"), "export function total(lines, taxRate = 0.1) {\n  const net = lines.reduce((s, l) => s + l.qty * l.price, 0)\n  return Math.round(net * (1 + taxRate) * 100) / 100\n}\n")
}

async function pool(items, n, fn) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i) }
  }))
  return results
}

function knownSkills(pluginDir) {
  const dir = path.join(pluginDir, "skills")
  return new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "SKILL.md"))) : [])
}

/** Commit of the plugin tree plus whether skills/ or hooks/ had uncommitted edits (they are tested as-is). */
function pluginTreeState(dir) {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim()
    const dirty = execFileSync("git", ["status", "--porcelain", "--", "skills", "hooks", ".claude-plugin"], { cwd: dir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim().split("\n").filter(Boolean).length
    return dirty ? `${sha} + ${dirty} uncommitted file(s) in skills/hooks` : sha
  } catch { return "not a git checkout" }
}

function tabulate(cases, rows) {
  const lines = ["| Case | Lang | Expect | Forbid | Pass | Rate (95% Wilson) | Skills called (per rep) | Premature tools | Infra fails |", "|---|---|---|---|---|---|---|---|---|"]
  let passTotal = 0
  let nTotal = 0
  for (const c of cases) {
    const rs = rows.filter((r) => r.case === c.id)
    const scored = rs.filter((r) => !r.verdict.infra)
    const k = scored.filter((r) => r.verdict.pass).length
    passTotal += k
    nTotal += scored.length
    const w = wilson(k, scored.length)
    const calls = rs.map((r) => r.verdict.called.join(">") || "-").join(" / ")
    const prem = rs.map((r) => r.verdict.premature.join(",") || "-").join(" / ")
    lines.push(`| ${c.id} | ${c.lang} | ${(c.expect ?? []).join(", ") || "-"} | ${(c.forbid ?? []).join(", ") || "-"} | ${k}/${scored.length} | ${pct(w.p, 0)} (${pct(w.lo, 0)}-${pct(w.hi, 0)}) | ${calls} | ${prem} | ${rs.length - scored.length} |`)
  }
  return { table: lines.join("\n"), passTotal, nTotal }
}

async function selfTest() {
  const dir = path.join(HERE, "fixtures")
  const spec = JSON.parse(fs.readFileSync(path.join(dir, "expectations.json"), "utf8"))
  const cases = JSON.parse(fs.readFileSync(path.join(HERE, "cases.json"), "utf8")).cases
  let failed = 0
  for (const f of spec) {
    const c = f.case ? cases.find((x) => x.id === f.case) : f.inlineCase
    const s = summarize(parseLines(fs.readFileSync(path.join(dir, f.file), "utf8")).events)
    const v = judge(c, s)
    const ok = v.pass === f.pass && JSON.stringify(v.called) === JSON.stringify(f.called) && JSON.stringify(v.premature) === JSON.stringify(f.premature)
    if (!ok) failed++
    console.log(`${ok ? "ok  " : "FAIL"} ${f.file}: pass=${v.pass} called=[${v.called}] premature=[${v.premature}] ${v.reasons.join("; ")}`)
  }
  console.log(failed ? `\nself-test: ${failed} fixture(s) disagree` : `\nself-test: all ${spec.length} fixtures agree`)
  process.exit(failed ? 1 : 0)
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  if (o.selfTest) return selfTest()
  const all = JSON.parse(fs.readFileSync(path.join(HERE, "cases.json"), "utf8")).cases
  const cases = o.cases ? all.filter((c) => o.cases.includes(c.id)) : all
  const skills = knownSkills(o.pluginDir)
  for (const c of cases) for (const s of [...(c.expect ?? []), ...(c.forbid ?? []), c.noToolsBefore?.skill].filter(Boolean)) {
    if (!skills.has(s)) console.warn(`warning: case ${c.id} names skill "${s}", which is not in ${o.pluginDir}/skills`)
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const out = o.out ?? scratchRoot(`triggering/${stamp}`)
  fs.mkdirSync(out, { recursive: true })
  const budget = new Budget(o.budget)
  const version = claudeVersion()
  const tree = pluginTreeState(o.pluginDir)
  console.log(`claude ${version}; ${cases.length} cases x ${o.reps} reps; budget $${o.budget}; out ${out}`)

  const jobs = cases.flatMap((c) => Array.from({ length: o.reps }, (_, rep) => ({ c, rep })))
  const rows = await pool(jobs, o.concurrency, async ({ c, rep }) => {
    const runDir = path.join(out, `${c.id}-r${rep + 1}`)
    if (budget.exhausted) return { case: c.id, rep, skipped: "budget", verdict: { pass: false, infra: true, called: [], premature: [], reasons: ["skipped: budget"] } }
    const project = path.join(runDir, "project")
    fs.mkdirSync(project, { recursive: true })
    makeProject(project)
    const { env, auth } = makeHermetic(runDir)
    const args = ["--plugin-dir", o.pluginDir, "--max-turns", String(o.maxTurns), "--disallowedTools", "WebFetch,WebSearch"]
    if (o.model) args.push("--model", o.model)
    const r = await runClaude({ prompt: c.prompt, args, cwd: project, env, transcript: path.join(runDir, "stream.jsonl"), timeoutMs: o.timeoutMs })
    budget.add(r.summary.result?.costUsd)
    const verdict = judge(c, r.summary)
    const row = { case: c.id, rep, auth, model: r.summary.init?.model ?? null, costUsd: r.summary.result?.costUsd ?? null, ms: r.ms, exitCode: r.exitCode, timedOut: r.timedOut, verdict, firstText: (r.summary.texts[0] ?? "").slice(0, 300), stderrTail: verdict.infra ? r.stderrTail : undefined }
    fs.writeFileSync(path.join(runDir, "verdict.json"), JSON.stringify(row, null, 2))
    console.log(`${verdict.pass ? "PASS" : verdict.infra ? "INFRA" : "FAIL"} ${c.id} r${rep + 1}  called=[${verdict.called.join(", ")}]  premature=[${verdict.premature.join(", ")}]  $${(row.costUsd ?? 0).toFixed(3)}  ${verdict.reasons.join("; ")}`)
    return row
  })

  const { table, passTotal, nTotal } = tabulate(cases, rows)
  const models = [...new Set(rows.map((r) => r.model).filter(Boolean))]
  const summary = [
    `# Skill triggering run ${stamp}`,
    "",
    `claude ${version}; model ${models.join(", ") || "unknown"}; ${o.reps} rep(s) per case; max-turns ${o.maxTurns}; plugin ${o.pluginDir} at ${tree}`,
    `Total spend: $${budget.spent.toFixed(2)}. Overall pass: ${passTotal}/${nTotal}.`,
    "",
    table,
    "",
  ].join("\n")
  fs.writeFileSync(path.join(out, "results.json"), JSON.stringify({ stamp, version, tree, models, reps: o.reps, spentUsd: budget.spent, rows }, null, 2))
  fs.writeFileSync(path.join(out, "summary.md"), summary)
  if (o.report) fs.writeFileSync(o.report, summary)
  console.log("\n" + summary)
  console.log(`transcripts and results: ${out}`)
  process.exit(passTotal === nTotal ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(2) })
