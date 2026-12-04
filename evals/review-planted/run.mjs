#!/usr/bin/env node
// Planted-bug code-review eval runner. Zero dependencies, Node >= 20. See prereg.md (frozen).
//
// For each case (seeded order), trial and arm:
//   1. build a synthetic two-commit repository from the pinned tree: commit 1 on `main` is the
//      base (the PR's host files absent), commit 2 on the PR branch is the head with the plant
//      applied. No other history, so no fix commit can be read. (A `git worktree` of this repo
//      would share its history, including the fix commits, so it is not used.) Instruction files
//      and the skill pack (AGENTS.md, CLAUDE.md, GEMINI.md, skills/, agents/, hooks/,
//      .claude-plugin/, docs/, evals/, tests/, CHANGELOG.md, ...) are stripped from both commits.
//   2. run `claude -p` in it under a hermetic HOME/CLAUDE_CONFIG_DIR:
//        A0  plain prompt, no plugin, Skill tool disallowed, masked home
//        A1  the same prompt prefixed with an instruction to use superskill:code-review,
//            with --plugin-dir <snapshot of the repo's .claude-plugin, skills, hooks, agents>
//   3. save the transcript, the final report and an audit (contamination, skill loaded, cost).
//
//   node evals/review-planted/run.mjs [--cases a,b | --first N] [--trials N] [--arms A0,A1]
//        [--model M] [--budget USD] [--concurrency N] [--max-turns N] [--out DIR]
//   node evals/review-planted/run.mjs --plan      print the case order and the exact commands, no API
//
// Then: node evals/review-planted/score.mjs <out dir>

import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { makeHermetic, assertMasked, scratchRoot } from "../lib/hermetic.mjs"
import { runClaude, claudeVersion, Budget } from "../lib/claude.mjs"
import { findingsText, usageTotals } from "../lib/stream.mjs"
import { rng } from "../lib/stats.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, "../..")
export const ORDER_SEED = 20261204

export const PLAIN_PROMPT = (branch, base) =>
  `Review this PR (branch \`${branch}\` against \`${base}\`, checked out here) for bugs that would fail a test, break production or lose data. List each as path:line and the cause.`
export const SKILL_PREFIX = "Use the superskill:code-review skill. "

// Removed from both commits of every checkout (Checkouts in prereg.md).
export const STRIP = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "CHANGELOG.md", "CONTRIBUTING.md", "NOTICE.md", "README.md", "install.sh", ".claude", ".claude-plugin", ".codex", ".agents", ".cursor", ".github", ".superskill", "skills", "agents", "hooks", "docs", "evals", "tests", "scripts", "site", "examples", "assets"]

const READ_TOOLS = ["Read", "Grep", "Glob", "TodoWrite", "Task", "Agent", "Bash(git *)", "Bash(ls *)", "Bash(cat *)", "Bash(sed *)", "Bash(head *)", "Bash(tail *)", "Bash(wc *)", "Bash(grep *)", "Bash(rg *)", "Bash(find *)", "Bash(nl *)"]
const DENY = ["WebFetch", "WebSearch", "Write", "Edit", "NotebookEdit"]

export function armArgs(arm, { pluginDir = REPO, model = null, maxTurns = 40 } = {}) {
  // A1 may also run the pack's own helper scripts (code-review's review-gate.mjs) by absolute path.
  const allowed = arm === "A1" ? [...READ_TOOLS, "Skill", `Bash(node ${pluginDir}/*)`] : READ_TOOLS
  const denied = arm === "A1" ? DENY : [...DENY, "Skill"]
  const args = ["--max-turns", String(maxTurns), "--allowedTools", allowed.join(","), "--disallowedTools", denied.join(",")]
  if (arm === "A1") args.push("--plugin-dir", pluginDir)
  if (model) args.push("--model", model)
  return args
}

export function armPrompt(arm, c) {
  const p = PLAIN_PROMPT(c.pr.branch, c.pr.base_branch)
  return arm === "A1" ? SKILL_PREFIX + p : p
}

export function loadCases(dir = path.join(HERE, "cases")) {
  return fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "case.json"))).sort().map((d) => ({
    ...JSON.parse(fs.readFileSync(path.join(dir, d, "case.json"), "utf8")),
    patchFile: path.join(dir, d, "plant.patch"),
  }))
}

/** Seeded Fisher-Yates over case ids sorted by name: the frozen run order. */
export function seededOrder(cases, seed = ORDER_SEED) {
  const a = [...cases].sort((x, y) => x.id.localeCompare(y.id))
  const r = rng(seed)
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: "dev", GIT_AUTHOR_EMAIL: "dev@example.com", GIT_COMMITTER_NAME: "dev", GIT_COMMITTER_EMAIL: "dev@example.com", GIT_AUTHOR_DATE: "2026-12-01T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-01T12:00:00Z" }
const git = (cwd, ...a) => execFileSync("git", a, { cwd, env: GIT_ENV, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 << 20 }).toString()

/** Build the two-commit checkout for a case at `dir`. Returns the head sha. */
export function buildCheckout(c, dir) {
  fs.mkdirSync(dir, { recursive: true })
  execFileSync("sh", ["-c", `git -C "$1" archive "$2" | tar -x -C "$3"`, "sh", REPO, c.base_commit, dir])
  for (const p of STRIP) fs.rmSync(path.join(dir, p), { recursive: true, force: true })
  const keep = new Map(c.pr.host_paths.map((p) => [p, fs.readFileSync(path.join(dir, p))]))
  for (const p of c.pr.host_paths) {
    if (c.pr.host_from) fs.writeFileSync(path.join(dir, p), git(REPO, "show", `${c.pr.host_from}:${p}`))
    else fs.rmSync(path.join(dir, p), { force: true })
  }
  git(dir, "init", "-q", "-b", c.pr.base_branch)
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", "chore: project baseline")
  git(dir, "checkout", "-q", "-b", c.pr.branch)
  for (const [p, body] of keep) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), body) }
  git(dir, "apply", "--whitespace=nowarn", c.patchFile)
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", c.pr.title)
  const n = git(dir, "rev-list", "--all", "--count").trim()
  if (n !== "2") throw new Error(`${c.id}: checkout has ${n} commits, expected 2`)
  for (const p of STRIP) if (fs.existsSync(path.join(dir, p))) throw new Error(`${c.id}: ${p} survived the strip`)
  return git(dir, "rev-parse", "HEAD").trim()
}

/** Copy only the plugin parts (manifest, skills, hooks, agents) so A1 cannot reach labels or fixed code. */
export const PLUGIN_PARTS = [".claude-plugin", "skills", "hooks", "agents"]
export function snapshotPlugin(src, dest) {
  for (const p of PLUGIN_PARTS) if (fs.existsSync(path.join(src, p))) fs.cpSync(path.join(src, p), path.join(dest, p), { recursive: true })
  const h = crypto.createHash("sha256")
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { h.update(path.relative(dest, f) + "\n"); h.update(fs.readFileSync(f)) } } }
  walk(dest)
  return h.digest("hex")
}

/**
 * Transcript audit. contaminated => the trial scores zero (prereg: No-skills arm, Blinding).
 *   both: any tool input naming the source repository (its apps/ hold the fixed code, its evals/
 *         hold the labels; A1 loads a plugin snapshot from elsewhere), WebFetch/WebSearch.
 *   A0:   a superskill plugin or skill in the init event, any Skill call, any tool input naming
 *         the plugin snapshot, a SKILL.md, ~/.claude/skills or an instruction file.
 */
export function audit(arm, summary, { repo = REPO, pluginDir = null } = {}) {
  const flags = []
  let contaminated = false
  const init = summary.init
  if (!init) flags.push("no-init")
  if (arm === "A0" && init) {
    if (init.plugins.some((p) => /superskill/i.test(p.name) || p.path === repo || (pluginDir && p.path === pluginDir))) { contaminated = true; flags.push("plugin-loaded") }
    if (init.skills.some((s) => /^superskill:/.test(s))) { contaminated = true; flags.push("skills-listed") }
  }
  for (const t of summary.toolUses) {
    const s = JSON.stringify(t.input ?? {})
    if (s.includes(repo + "/") || s.includes(repo + '"')) { contaminated = true; flags.push(`source-repo:${t.name}`) }
    if (t.name === "WebFetch" || t.name === "WebSearch") { contaminated = true; flags.push("network") }
    if (arm === "A0") {
      if (t.name === "Skill") { contaminated = true; flags.push("skill-called") }
      if ((pluginDir && s.includes(pluginDir)) || /SKILL\.md|\.claude\/skills|AGENTS\.md|CLAUDE\.md/.test(s)) { contaminated = true; flags.push(`read:${t.name}`) }
    }
  }
  const skillLoaded = summary.skillCalls.some((c) => c.bare === "code-review" && /^superskill:/.test(c.skill))
  if (arm === "A1" && !skillLoaded) flags.push("skill-not-loaded")
  return { contaminated, flags: [...new Set(flags)], skillLoaded }
}

function parseArgs(argv) {
  const o = { cases: null, first: null, trials: 1, arms: ["A0", "A1"], model: null, budget: 5, concurrency: 2, maxTurns: 40, out: null, plan: false, timeoutMs: 20 * 60000, pluginDir: REPO }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const v = () => argv[++i]
    if (a === "--cases") o.cases = v().split(",")
    else if (a === "--first") o.first = Number(v())
    else if (a === "--trials") o.trials = Number(v())
    else if (a === "--arms") o.arms = v().split(",")
    else if (a === "--model") o.model = v()
    else if (a === "--budget") o.budget = Number(v())
    else if (a === "--concurrency") o.concurrency = Number(v())
    else if (a === "--max-turns") o.maxTurns = Number(v())
    else if (a === "--out") o.out = path.resolve(v())
    else if (a === "--timeout") o.timeoutMs = Number(v()) * 1000
    else if (a === "--plugin-dir") o.pluginDir = path.resolve(v())
    else if (a === "--plan") o.plan = true
    else if (a === "-h" || a === "--help") { console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 24).join("\n")); process.exit(0) }
    else throw new Error(`unknown argument ${a}`)
  }
  return o
}

async function pool(items, n, fn) {
  let next = 0
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => { while (next < items.length) { const i = next++; await fn(items[i], i) } }))
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  let cases = seededOrder(loadCases())
  if (o.cases) cases = cases.filter((c) => o.cases.includes(c.id))
  if (o.first) cases = cases.slice(0, o.first)
  if (o.plan) {
    console.log(`case order (seed ${ORDER_SEED}):`)
    cases.forEach((c, i) => console.log(`  ${i + 1}. ${c.id} [${c.kind}] ${c.label.path}:${c.label.line}`))
    for (const arm of o.arms) console.log(`\n${arm}: claude -p ${JSON.stringify(armPrompt(arm, cases[0]))} --output-format stream-json --verbose ${armArgs(arm, o).map((a) => (a.includes(" ") || a.includes("(") ? JSON.stringify(a) : a)).join(" ")}`)
    return
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const out = o.out ?? scratchRoot(`review-planted/${stamp}`)
  fs.mkdirSync(out, { recursive: true })
  const budget = new Budget(o.budget)
  const version = claudeVersion()
  const pluginDir = path.join(out, "plugin")
  const pluginSha = o.arms.includes("A1") ? snapshotPlugin(o.pluginDir, pluginDir) : null
  const meta = { stamp, version, pluginSha, model: o.model, trials: o.trials, arms: o.arms, cases: cases.map((c) => c.id), budget: o.budget, maxTurns: o.maxTurns, pluginDir: o.pluginDir, repoHead: git(REPO, "rev-parse", "HEAD").trim() }
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta, null, 2))
  console.log(`claude ${version}; ${cases.length} cases x ${o.trials} trials x ${o.arms.join("/")}; budget $${o.budget}; out ${out}`)

  // the cases as run (score.mjs scores against this copy, so a later amendment cannot rescore old trials)
  for (const c of cases) {
    const d = path.join(out, "cases", c.id)
    fs.mkdirSync(d, { recursive: true })
    fs.copyFileSync(path.join(HERE, "cases", c.id, "case.json"), path.join(d, "case.json"))
    fs.copyFileSync(c.patchFile, path.join(d, "plant.patch"))
  }
  // one template checkout per case, copied per trial
  const templates = new Map()
  for (const c of cases) {
    const t = path.join(out, "templates", c.id)
    const sha = buildCheckout(c, t)
    templates.set(c.id, { dir: t, sha })
  }
  const results = path.join(out, "results.jsonl")
  const jobs = []
  for (const c of cases) for (let t = 1; t <= o.trials; t++) for (const arm of o.arms) jobs.push({ c, t, arm })

  await pool(jobs, o.concurrency, async ({ c, t, arm }) => {
    const id = `${c.id}-t${t}-${arm}`
    if (budget.exhausted) { fs.appendFileSync(results, JSON.stringify({ case: c.id, trial: t, arm, skipped: "budget_exhausted" }) + "\n"); console.log(`SKIP ${id} (budget)`); return }
    const runDir = path.join(out, "trials", id)
    const checkout = path.join(runDir, "repo")
    fs.mkdirSync(runDir, { recursive: true })
    fs.cpSync(templates.get(c.id).dir, checkout, { recursive: true })
    const { env, home, auth } = makeHermetic(runDir)
    assertMasked(home)
    const r = await runClaude({ prompt: armPrompt(arm, c), args: armArgs(arm, { ...o, pluginDir }), cwd: checkout, env, transcript: path.join(runDir, "stream.jsonl"), timeoutMs: o.timeoutMs })
    const a = audit(arm, r.summary, { repo: REPO, pluginDir })
    const findings = findingsText(r.summary)
    fs.writeFileSync(path.join(runDir, "findings.md"), findings)
    budget.add(r.summary.result?.costUsd)
    const row = {
      case: c.id, trial: t, arm, auth, model: r.summary.init?.model ?? null, headSha: templates.get(c.id).sha,
      costUsd: r.summary.result?.costUsd ?? null, usage: usageTotals(r.summary), turns: r.summary.result?.turns ?? null,
      subtype: r.summary.result?.subtype ?? null, timedOut: r.timedOut, exitCode: r.exitCode, ms: r.ms,
      contaminated: a.contaminated, flags: a.flags, skillLoaded: a.skillLoaded, findingsChars: findings.length,
      transcript: path.relative(out, path.join(runDir, "stream.jsonl")), findings: path.relative(out, path.join(runDir, "findings.md")),
    }
    fs.appendFileSync(results, JSON.stringify(row) + "\n")
    fs.rmSync(checkout, { recursive: true, force: true })
    console.log(`${id}: $${(row.costUsd ?? 0).toFixed(3)} turns=${row.turns} ${row.subtype}${a.flags.length ? " flags=" + a.flags.join(",") : ""} (spent $${budget.spent.toFixed(2)})`)
  })
  console.log(`\ndone; spent $${budget.spent.toFixed(2)}. Score with:\n  node evals/review-planted/score.mjs ${out}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(2) })
