// Tests for review-gate.mjs. Run: node --test 'skills/code-review/scripts/*.test.mjs'
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import {
  parseFindings,
  verifyFinding,
  mergeFindings,
  gate,
  formatReport,
  quoteMatches,
  normalizeSeverity,
  main,
} from "./review-gate.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const script = path.join(here, "review-gate.mjs")

function fixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "review-gate-"))
  fs.mkdirSync(path.join(dir, "src"))
  const lines = [
    "export async function charge(order) {", // 1
    "  const res = await provider.charge(order.total)", // 2
    "  try {", // 3
    "    await save(res)", // 4
    "  } catch (e) {}", // 5
    "  return res", // 6
    "}", // 7
    "", // 8
    "export function refund(id) {", // 9
    "  return provider.refund(id)", // 10
    "}", // 11
  ]
  fs.writeFileSync(path.join(dir, "src", "charge.ts"), lines.join("\n"))
  return dir
}

const critical = (over = {}) =>
  JSON.stringify({
    severity: "Critical",
    confidence: 8,
    path: "src/charge.ts",
    line: 5,
    quote: "} catch (e) {}",
    trigger: "save() throws after the provider charged the card",
    trace: "charge -> provider.charge ok -> save throws -> swallowed -> caller retries -> double charge",
    guards_checked: "callers of charge(): jobs/retry.ts retries on any falsy result",
    summary: "save error swallowed after a successful charge",
    fix: "rethrow and mark the order for reconciliation",
    lens: "correctness",
    fingerprint: "charge-swallow",
    ...over,
  })

test("normalizeSeverity maps common labels", () => {
  assert.equal(normalizeSeverity("CRITICAL"), "Critical")
  assert.equal(normalizeSeverity("important"), "Important")
  assert.equal(normalizeSeverity("Minor"), "Minor")
  assert.equal(normalizeSeverity("bogus"), null)
})

test("parseFindings accepts JSONL, NO FINDINGS and ignores prose", () => {
  const r = parseFindings([critical(), "NO FINDINGS", "Verdict: CHANGES_REQUESTED", "{not json"].join("\n"))
  assert.equal(r.findings.length, 1)
  assert.equal(r.noFindings, 1)
  assert.equal(r.ignored, 1)
  assert.equal(r.malformed.length, 1)
})

test("a fully evidenced Critical stays Critical", () => {
  const repo = fixtureRepo()
  const { finding, dropped } = verifyFinding(JSON.parse(critical()), repo)
  assert.equal(dropped, undefined)
  assert.equal(finding.severity, "Critical")
  assert.equal(finding.quoteVerified, true)
})

test("quote is accepted within 3 lines and rejected beyond", () => {
  const lines = fs.readFileSync(path.join(fixtureRepo(), "src", "charge.ts"), "utf8").split("\n")
  assert.equal(quoteMatches(lines, 2, "} catch (e) {}"), true) // line 5 is 3 away
  assert.equal(quoteMatches(lines, 9, "} catch (e) {}"), false) // 4 away
  assert.equal(quoteMatches(lines, 5, "+  } catch (e) {}"), true) // diff marker stripped
  assert.equal(quoteMatches(lines, 5, "catch   (e)   {}"), true) // whitespace normalized
})

test("a quote that is not on disk drops the finding", () => {
  const repo = fixtureRepo()
  const r = verifyFinding(JSON.parse(critical({ quote: "catch (err) { log(err) }" })), repo)
  assert.match(r.dropped, /quote not found/)
})

test("missing file, line past end and path escape are dropped", () => {
  const repo = fixtureRepo()
  assert.match(verifyFinding(JSON.parse(critical({ path: "src/nope.ts" })), repo).dropped, /not found/)
  assert.match(verifyFinding(JSON.parse(critical({ line: 99 })), repo).dropped, /past the end/)
  assert.match(verifyFinding(JSON.parse(critical({ path: "../etc/passwd" })), repo).dropped, /outside/)
  assert.match(verifyFinding(JSON.parse(critical({ line: undefined })), repo).dropped, /no path:line/)
})

test("a Critical without trigger or guards check is demoted to Important", () => {
  const repo = fixtureRepo()
  const noTrigger = verifyFinding(JSON.parse(critical({ trigger: "" })), repo).finding
  assert.equal(noTrigger.severity, "Important")
  assert.match(noTrigger.notes[0], /trigger/)
  const noGuards = verifyFinding(JSON.parse(critical({ guards_checked: false })), repo).finding
  assert.equal(noGuards.severity, "Important")
  assert.match(noGuards.notes[0], /guards check/)
})

test("a Critical without a verbatim quote is demoted", () => {
  const repo = fixtureRepo()
  const f = verifyFinding(JSON.parse(critical({ quote: undefined })), repo).finding
  assert.equal(f.severity, "Important")
  assert.match(f.notes[0], /verbatim quote/)
})

test("findings merge by fingerprint, keep the highest severity and record confirmations", () => {
  const repo = fixtureRepo()
  const input = [
    critical({ lens: "correctness" }),
    critical({ lens: "adversarial", severity: "Important", confidence: 9 }),
    JSON.stringify({ severity: "Minor", path: "src/charge.ts", line: 10, summary: "name", lens: "clean-code" }),
  ].join("\n")
  const r = gate(input, { repo })
  assert.equal(r.findings.length, 2)
  const top = r.findings[0]
  assert.equal(top.severity, "Critical")
  assert.equal(top.confidence, 9)
  assert.deepEqual(top.lenses.sort(), ["adversarial", "correctness"])
  assert.equal(r.counts.Critical, 1)
  assert.equal(r.counts.Minor, 1)
})

test("findings without a fingerprint merge on path:line and keep differing summaries", () => {
  const a = { severity: "Important", path: "a.ts", line: 3, lens: "tests", summary: "no test for empty list", notes: [] }
  const merged = mergeFindings([a, { ...a }, { ...a, lens: "security", severity: "Critical", summary: "authz missing" }, { ...a, line: 4 }])
  assert.equal(merged.length, 2)
  const top = merged.find((f) => f.line === 3)
  assert.equal(top.severity, "Critical")
  assert.equal(top.summary, "authz missing")
  assert.deepEqual(top.lenses, ["tests", "security"])
  assert.ok(top.notes.includes("also: no test for empty list (tests)"))
})

test("report always prints the Second model line and NO FINDINGS", () => {
  const repo = fixtureRepo()
  const r = gate("NO FINDINGS\nNO FINDINGS", { repo })
  const text = formatReport(r)
  assert.match(text, /^Second model: unavailable \(not reported to review-gate\)$/m)
  assert.match(text, /Result: NO FINDINGS/)
  const named = formatReport(r, { secondModel: "unavailable (codex not installed)" })
  assert.match(named, /^Second model: unavailable \(codex not installed\)$/m)
})

test("main returns 1 with a verified Critical, 0 without, 2 on malformed input", () => {
  const repo = fixtureRepo()
  const sink = () => {}
  assert.equal(main(["--repo", repo], { stdin: critical(), stdout: sink, stderr: sink }), 1)
  assert.equal(main(["--repo", repo], { stdin: critical({ trigger: "" }), stdout: sink, stderr: sink }), 0)
  assert.equal(main(["--repo", repo], { stdin: "{oops", stdout: sink, stderr: sink }), 2)
  assert.equal(main(["--bogus"], { stdout: sink, stderr: sink }), 2)
})

test("CLI reads JSONL files and prints the report", () => {
  const repo = fixtureRepo()
  const file = path.join(repo, "findings.jsonl")
  fs.writeFileSync(file, [critical(), "NO FINDINGS"].join("\n"))
  const r = spawnSync(process.execPath, [script, "--repo", repo, "--second-model", "codex: completed", file], { encoding: "utf8" })
  assert.equal(r.status, 1, r.stderr)
  assert.match(r.stdout, /Second model: codex: completed/)
  assert.match(r.stdout, /src\/charge\.ts:5 - save error swallowed/)
})

test("CLI reads stdin when no file is given", () => {
  const repo = fixtureRepo()
  const r = spawnSync(process.execPath, [script, "--repo", repo, "--json"], { input: "NO FINDINGS\n", encoding: "utf8" })
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.noFindings, 1)
  assert.equal(out.findings.length, 0)
})
