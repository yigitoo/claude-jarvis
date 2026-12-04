#!/usr/bin/env node
// Score a planted-bug review run. Zero dependencies, Node >= 20.
//
//   node evals/review-planted/score.mjs <run dir> [--report FILE.md] [--allow-unfrozen]
//   node evals/review-planted/score.mjs --self-test     decoys + recorded fixture reports, no API
//
// Applies the frozen catch rule (catch.mjs) to every trial's final report, scores contaminated
// trials zero, and reports per arm: catches, catch rate, cost per run and per catch (from the
// stream-json result event), and the paired A1 minus A0 difference by case with a seeded paired
// bootstrap 95% interval (primary) and a paired t interval (secondary). Applies the decision
// table from prereg.md only when the run is complete.

import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { fileURLToPath } from "node:url"
import { catches, decoys } from "./catch.mjs"
import { loadCases, audit, buildCheckout, seededOrder, STRIP } from "./run.mjs"
import { mean, pairedBootstrap, pairedT, pct } from "../lib/stats.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))

export function sha256File(p) { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") }

/** sha256 over every case.json and plant.patch, in sorted path order. */
export function casesHash(dir = path.join(HERE, "cases")) {
  const h = crypto.createHash("sha256")
  for (const d of fs.readdirSync(dir).sort()) for (const f of ["case.json", "plant.patch"]) {
    const p = path.join(dir, d, f)
    if (fs.existsSync(p)) { h.update(`${d}/${f}\n`); h.update(fs.readFileSync(p)) }
  }
  return h.digest("hex")
}

function frozenHashes() {
  const pre = fs.readFileSync(path.join(HERE, "prereg.md"), "utf8")
  return {
    catch: pre.match(/catch\.mjs sha256:\s*`?([0-9a-f]{64})/)?.[1] ?? null,
    cases: pre.match(/cases sha256:\s*`?([0-9a-f]{64})/)?.[1] ?? null,
  }
}

const money = (x) => (Number.isFinite(x) ? `$${x.toFixed(2)}` : "n/a")
const pp = (x) => (Number.isFinite(x) ? `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}` : "n/a")

export function scoreRows(rows, cases, readFindings) {
  const byId = new Map(cases.map((c) => [c.id, c]))
  return rows.filter((r) => !r.skipped).map((r) => {
    const c = byId.get(r.case)
    const text = readFindings(r)
    const hit = c ? catches(text, c.label) : { caught: false, block: null }
    return { ...r, caught: !r.contaminated && hit.caught, rawCaught: hit.caught, block: hit.block }
  })
}

export function summarizeArms(scored, arms) {
  return arms.map((arm) => {
    const rs = scored.filter((r) => r.arm === arm)
    const caught = rs.filter((r) => r.caught).length
    const cost = rs.reduce((a, r) => a + (r.costUsd ?? 0), 0)
    return {
      arm, trials: rs.length, caught, rate: rs.length ? caught / rs.length : NaN,
      costTotal: cost, costPerRun: rs.length ? cost / rs.length : NaN, costPerCatch: caught ? cost / caught : NaN,
      contaminated: rs.filter((r) => r.contaminated).length,
      skillNotLoaded: rs.filter((r) => r.flags?.includes("skill-not-loaded")).length,
      incomplete: rs.filter((r) => r.timedOut || (r.subtype && r.subtype !== "success")).length,
      outputTokens: rs.reduce((a, r) => a + (r.usage?.output ?? 0), 0),
    }
  })
}

/** Per-case catch rate per arm, and the paired difference (b minus a) for cases that ran both. */
export function pairedByCase(scored, a = "A0", b = "A1") {
  const ids = [...new Set(scored.map((r) => r.case))]
  const perCase = ids.map((id) => {
    const ra = scored.filter((r) => r.case === id && r.arm === a)
    const rb = scored.filter((r) => r.case === id && r.arm === b)
    const rateA = ra.length ? mean(ra.map((r) => (r.caught ? 1 : 0))) : NaN
    const rateB = rb.length ? mean(rb.map((r) => (r.caught ? 1 : 0))) : NaN
    return { id, rateA, rateB, diff: rateB - rateA, nA: ra.length, nB: rb.length }
  })
  const diffs = perCase.filter((c) => c.nA && c.nB).map((c) => c.diff)
  return { perCase, boot: pairedBootstrap(diffs), t: pairedT(diffs) }
}

/** The prereg decision table. Only a complete run gets a decision. */
export function decide({ complete, boot, a1, a0 }) {
  if (!complete) return "NO DECISION: the run is incomplete (pilot, partial or stopped). Every finished trial is reported; nothing changes."
  if (boot.lo > 0) return "KEEP: A1 catches more than A0 (interval entirely above 0). code-review stays; the next step is the panel arm (A2)."
  if (boot.hi < 0) return "CUT-CANDIDATE: A1 catches fewer than A0 (interval entirely below 0). Open a cut plan for code-review's reviewing half, as gstack did for /cso."
  if (boot.lo >= -0.1 && a0.costPerCatch && a1.costPerCatch > 1.5 * a0.costPerCatch) return "FIX: no measured gain and A1 costs more than 1.5x per catch. Shrink code-review's reviewing half and re-run."
  return "NULL: no measured difference. code-review stays as is, the null is published with this run's smallest detectable difference, and A2/A3 are run before any change."
}

function report({ meta, scored, cases, arms, sums, paired, hashes, frozen, complete }) {
  const s = (a) => sums.find((x) => x.arm === a)
  const lines = []
  lines.push(`# Planted-bug review eval: ${meta.stamp}`)
  lines.push("")
  lines.push(`claude ${meta.version}; model ${[...new Set(scored.map((r) => r.model).filter(Boolean))].join(", ") || "unknown"}; ${meta.cases.length} case(s) x ${meta.trials} trial(s) x ${meta.arms.join("/")}; max-turns ${meta.maxTurns}; repo HEAD ${meta.repoHead.slice(0, 7)}.`)
  lines.push(`catch.mjs sha256 ${hashes.catch.slice(0, 12)} (${hashes.catch === frozen.catch ? "matches prereg" : "DOES NOT match prereg"}); cases sha256 ${hashes.cases.slice(0, 12)} (${hashes.cases === frozen.cases ? "matches prereg" : "DOES NOT match prereg"}).`)
  lines.push(complete ? "The run is complete." : "**The run is partial: it is a pilot, not a result. No decision is taken from it.**")
  lines.push("")
  lines.push("| Arm | Trials | Caught | Catch rate | Cost total | Cost per run | Cost per catch | Contaminated | Skill not loaded | Incomplete |")
  lines.push("|---|---|---|---|---|---|---|---|---|---|")
  for (const x of sums) lines.push(`| ${x.arm} | ${x.trials} | ${x.caught} | ${pct(x.rate)} | ${money(x.costTotal)} | ${money(x.costPerRun)} | ${money(x.costPerCatch)} | ${x.contaminated} | ${x.arm === "A1" ? x.skillNotLoaded : "-"} | ${x.incomplete} |`)
  lines.push("")
  if (arms.includes("A0") && arms.includes("A1")) {
    lines.push(`Paired A1 minus A0 by case (${paired.boot.n} case(s)): ${pp(paired.boot.mean)} points; bootstrap 95% ${pp(paired.boot.lo)} to ${pp(paired.boot.hi)}; paired t 95% ${pp(paired.t.lo)} to ${pp(paired.t.hi)}.`)
    lines.push("")
    lines.push(`Decision (prereg table): ${decide({ complete, boot: paired.boot, a1: s("A1"), a0: s("A0") })}`)
    lines.push("")
    lines.push("| Case | Kind | A0 rate | A1 rate | A1 - A0 |")
    lines.push("|---|---|---|---|---|")
    for (const c of paired.perCase) lines.push(`| ${c.id} | ${cases.find((x) => x.id === c.id)?.kind ?? "?"} | ${pct(c.rateA, 0)} | ${pct(c.rateB, 0)} | ${pp(c.diff)} |`)
    lines.push("")
  }
  lines.push("| Trial | Arm | Caught | Cost | Turns | End | Flags | Matching finding (first 160 chars) |")
  lines.push("|---|---|---|---|---|---|---|---|")
  for (const r of scored) lines.push(`| ${r.case} t${r.trial} | ${r.arm} | ${r.caught ? "yes" : r.rawCaught ? "zeroed" : "no"} | ${money(r.costUsd)} | ${r.turns ?? "?"} | ${r.timedOut ? "timeout" : r.subtype ?? "?"} | ${(r.flags ?? []).join(", ") || "-"} | ${(r.block ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").slice(0, 160)} |`)
  lines.push("")
  return lines.join("\n")
}

async function selfTest() {
  let fail = 0
  const cases = loadCases()
  let n = 0
  for (const c of cases) for (const d of decoys(c.label)) {
    n++
    const got = catches(d.text, c.label).caught
    if (got !== d.expect) { fail++; console.log(`FAIL decoy ${c.id} ${d.kind}: got ${got}, want ${d.expect}`) }
  }
  console.log(`decoys: ${n - fail}/${n} scored as required (${cases.length} cases x 5 shapes)`)
  const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "reports.json"), "utf8"))
  for (const f of fx) {
    const c = cases.find((x) => x.id === f.case)
    const got = catches(f.text, c.label).caught
    const ok = got === f.expect
    if (!ok) fail++
    console.log(`${ok ? "ok  " : "FAIL"} report fixture ${f.name}: caught=${got}`)
  }
  // transcript audit on synthetic summaries
  const init = (plugins, skills) => ({ model: "m", plugins, skills, tools: [] })
  const sum = (i, tools, skillCalls = []) => ({ init: i, toolUses: tools, skillCalls, texts: [], result: null, premature: [] })
  const R = "/src/repo", P = "/scratch/run/plugin"
  const auditCases = [
    ["A0 clean", audit("A0", sum(init([], []), [{ name: "Read", input: { file_path: "/scratch/run/trials/x/repo/a.ts" } }]), { repo: R, pluginDir: P }).contaminated, false],
    ["A0 plugin listed", audit("A0", sum(init([{ name: "superskill", path: P }], ["superskill:code-review"]), []), { repo: R, pluginDir: P }).contaminated, true],
    ["A0 reads SKILL.md", audit("A0", sum(init([], []), [{ name: "Read", input: { file_path: "/x/SKILL.md" } }]), { repo: R, pluginDir: P }).contaminated, true],
    ["A1 reads plugin", audit("A1", sum(init([{ name: "superskill", path: P }], []), [{ name: "Read", input: { file_path: P + "/skills/superskill/prompts/reviewer.md" } }], [{ skill: "superskill:code-review", bare: "code-review" }]), { repo: R, pluginDir: P }).contaminated, false],
    ["A1 reads source repo", audit("A1", sum(init([], []), [{ name: "Bash", input: { command: "cat " + R + "/apps/a.ts" } }]), { repo: R, pluginDir: P }).contaminated, true],
    ["A1 skill not loaded flagged", audit("A1", sum(init([], []), []), { repo: R, pluginDir: P }).flags.includes("skill-not-loaded"), true],
  ]
  for (const [name, got, want] of auditCases) { const ok = got === want; if (!ok) fail++; console.log(`${ok ? "ok  " : "FAIL"} audit: ${name}`) }
  // checkout build: two commits, strip list gone, plant present (no API)
  try {
    const os = await import("node:os")
    const c = seededOrder(cases)[0]
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "checkout-selftest-"))
    buildCheckout(c, path.join(d, "repo"))
    const planted = fs.readFileSync(path.join(d, "repo", c.label.path), "utf8").split("\n")[c.label.line - 1] ?? ""
    const ok = STRIP.every((p) => !fs.existsSync(path.join(d, "repo", p))) && planted.trim().length > 0
    fs.rmSync(d, { recursive: true, force: true })
    if (!ok) fail++
    console.log(`${ok ? "ok  " : "FAIL"} checkout build for ${c.id}: labelled line ${c.label.line} = ${planted.trim().slice(0, 70)}`)
  } catch (e) { fail++; console.log(`FAIL checkout build: ${e.message}`) }
  // statistics on a known input
  const scored = [
    { case: "x", arm: "A0", caught: false, costUsd: 1 }, { case: "x", arm: "A1", caught: true, costUsd: 2 },
    { case: "y", arm: "A0", caught: true, costUsd: 1 }, { case: "y", arm: "A1", caught: true, costUsd: 2 },
    { case: "z", arm: "A0", caught: false, costUsd: 1 }, { case: "z", arm: "A1", caught: false, costUsd: 2 },
  ]
  const p = pairedByCase(scored)
  const sums = summarizeArms(scored, ["A0", "A1"])
  const statsOk = Math.abs(p.boot.mean - 1 / 3) < 1e-9 && p.boot.lo >= 0 && p.boot.hi <= 1 && sums[1].costPerCatch === 3 && sums[0].costPerCatch === 3
  if (!statsOk) fail++
  console.log(`${statsOk ? "ok  " : "FAIL"} paired stats: mean ${p.boot.mean.toFixed(3)}, bootstrap [${p.boot.lo.toFixed(3)}, ${p.boot.hi.toFixed(3)}], cost/catch A0 ${sums[0].costPerCatch} A1 ${sums[1].costPerCatch}`)
  console.log(fail ? `\nself-test: ${fail} failure(s)` : "\nself-test: all checks pass")
  process.exit(fail ? 1 : 0)
}

function main() {
  const argv = process.argv.slice(2)
  if (argv.includes("--self-test") || argv.includes("--dry-run")) return selfTest()
  const dir = argv.find((a) => !a.startsWith("--"))
  if (!dir) { console.error("usage: score.mjs <run dir> [--report FILE.md] [--allow-unfrozen] | --self-test"); process.exit(2) }
  const reportPath = argv.includes("--report") ? path.resolve(argv[argv.indexOf("--report") + 1]) : null
  const hashes = { catch: sha256File(path.join(HERE, "catch.mjs")), cases: casesHash() }
  const frozen = frozenHashes()
  if ((hashes.catch !== frozen.catch || hashes.cases !== frozen.cases) && !argv.includes("--allow-unfrozen")) {
    console.error(`catch.mjs or cases/ differ from the hashes frozen in prereg.md (catch ${hashes.catch} vs ${frozen.catch}; cases ${hashes.cases} vs ${frozen.cases}). Pass --allow-unfrozen to score anyway (the report says so).`)
    process.exit(3)
  }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"))
  const rows = fs.readFileSync(path.join(dir, "results.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  const asRun = path.join(dir, "cases")
  const cases = fs.existsSync(asRun) ? loadCases(asRun) : loadCases()
  const scored = scoreRows(rows, cases, (r) => (r.findings && fs.existsSync(path.join(dir, r.findings)) ? fs.readFileSync(path.join(dir, r.findings), "utf8") : ""))
  scored.sort((a, b) => a.case.localeCompare(b.case) || a.trial - b.trial || a.arm.localeCompare(b.arm))
  const arms = meta.arms
  const sums = summarizeArms(scored, arms)
  const paired = pairedByCase(scored)
  const complete = loadCases().length === meta.cases.length && hashes.cases === frozen.cases && (!fs.existsSync(asRun) || casesHash(asRun) === frozen.cases) && meta.trials >= 3 && rows.every((r) => !r.skipped) && scored.length === cases.length * meta.trials * arms.length
  const md = report({ meta, scored, cases, arms, sums, paired, hashes, frozen, complete })
  fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify({ hashes, sums, paired, complete, scored: scored.map(({ block, ...r }) => r) }, null, 2))
  if (reportPath) fs.writeFileSync(reportPath, md)
  console.log(md)
}

main()
