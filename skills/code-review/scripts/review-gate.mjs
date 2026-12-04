#!/usr/bin/env node
// review-gate: verify, demote, merge and print review-panel findings. Zero dependencies, Node >= 18.
//
//   node review-gate.mjs [--repo <dir>] [--second-model "<status>"] [--readers "<list>"] [--json] [file.jsonl ...]
//
// Input: JSONL from one or more readers (files, or stdin when no file is given). Each finding is one
// JSON object per line with: severity (Critical | Important | Minor), confidence (1-10), path, line,
// quote, trigger, trace, guards_checked, summary, fix, lens, fingerprint. A line that is exactly
// `NO FINDINGS` is a valid, complete result for that reader. Other non-JSON lines are ignored.
//
// For each finding the gate:
//   - re-opens path:line inside --repo (default: cwd); a missing file, an out-of-range line or a path
//     outside the repo drops the finding;
//   - checks that `quote` appears within 3 lines of `line`; a quote that is not there drops the finding;
//   - demotes a Critical to Important when it has no quote, no trigger or no guards check;
//   - merges findings that share a fingerprint (default `path:line`), keeping the highest severity and
//     confidence, recording which lenses confirmed it, and keeping any differing summary as a note.
// Then it prints the report, always including a `Second model:` line.
//
// Exit codes: 0 = no verified Critical; 1 = at least one verified Critical; 2 = usage error or
// malformed JSON input.

import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

export const QUOTE_WINDOW = 3
const SEVERITIES = ["Critical", "Important", "Minor"]
const RANK = { Critical: 3, Important: 2, Minor: 1 }

export function normalizeSeverity(value) {
  const s = String(value ?? "").trim().toLowerCase()
  if (s === "critical" || s === "p0" || s === "p1") return "Critical"
  if (s === "important" || s === "high" || s === "p2") return "Important"
  if (s === "minor" || s === "low" || s === "medium" || s === "p3" || s === "informational") return "Minor"
  return null
}

// Parse reader output. Returns { findings, noFindings, malformed, ignored }.
export function parseFindings(text, source = "input") {
  const findings = []
  const malformed = []
  let noFindings = 0
  let ignored = 0
  const lines = String(text).split(/\r?\n/)
  lines.forEach((raw, i) => {
    const line = raw.trim()
    if (!line) return
    if (/^NO FINDINGS\.?$/i.test(line)) { noFindings++; return }
    if (!line.startsWith("{")) { ignored++; return }
    try {
      const obj = JSON.parse(line)
      if (obj === null || typeof obj !== "object" || Array.isArray(obj)) throw new Error("not an object")
      findings.push({ ...obj, _source: `${source}:${i + 1}` })
    } catch (e) {
      malformed.push({ source: `${source}:${i + 1}`, error: e.message })
    }
  })
  return { findings, noFindings, malformed, ignored }
}

function present(v) {
  if (v === undefined || v === null || v === false) return false
  if (typeof v === "string") return v.trim().length > 0 && !/^(no|none|false|n\/a)$/i.test(v.trim())
  if (Array.isArray(v)) return v.length > 0
  return true
}

function squash(s) {
  return String(s).replace(/\s+/g, " ").trim()
}

// Strip diff markers a reader may have copied from a patch ("+  foo()" -> "foo()").
function cleanQuote(q) {
  return String(q)
    .split(/\r?\n/)
    .map((l) => l.replace(/^[+-](?![+-])/, ""))
    .join("\n")
}

export function quoteMatches(fileLines, lineNo, quote, window = QUOTE_WINDOW) {
  const from = Math.max(1, lineNo - window)
  const to = Math.min(fileLines.length, lineNo + window)
  const needle = squash(cleanQuote(quote))
  if (!needle) return false
  const hay = squash(fileLines.slice(from - 1, to).join("\n"))
  return hay.includes(needle)
}

// Verify one finding against the repository. Returns { finding, dropped?: reason }.
export function verifyFinding(input, repo, readFile = (p) => fs.readFileSync(p, "utf8")) {
  const f = { ...input, notes: [] }
  const sev = normalizeSeverity(f.severity)
  if (!sev) return { finding: f, dropped: `unknown severity "${f.severity}"` }
  f.severity = sev
  f.originalSeverity = sev
  if (!present(f.path) || !Number.isInteger(Number(f.line)) || Number(f.line) < 1) {
    return { finding: f, dropped: "no path:line" }
  }
  f.line = Number(f.line)
  const root = path.resolve(repo)
  const abs = path.resolve(root, String(f.path))
  if (abs !== root && !abs.startsWith(root + path.sep)) return { finding: f, dropped: "path outside the repository" }
  let text
  try {
    text = readFile(abs)
  } catch {
    return { finding: f, dropped: `${f.path} not found` }
  }
  const fileLines = text.split(/\r?\n/)
  if (f.line > fileLines.length) return { finding: f, dropped: `line ${f.line} is past the end of ${f.path} (${fileLines.length} lines)` }

  if (present(f.quote)) {
    if (!quoteMatches(fileLines, f.line, f.quote)) {
      return { finding: f, dropped: `quote not found within ${QUOTE_WINDOW} lines of ${f.path}:${f.line}` }
    }
    f.quoteVerified = true
  }

  if (f.severity === "Critical") {
    const missing = []
    if (!present(f.quote)) missing.push("verbatim quote")
    if (!present(f.trigger)) missing.push("trigger")
    if (!present(f.guards_checked)) missing.push("guards check")
    if (missing.length) {
      f.severity = "Important"
      f.notes.push(`demoted from Critical: missing ${missing.join(", ")}`)
    }
  }
  return { finding: f }
}

export function fingerprintOf(f) {
  if (present(f.fingerprint)) return String(f.fingerprint)
  return `${f.path}:${f.line}`
}

// Merge verified findings by fingerprint.
export function mergeFindings(findings) {
  const groups = new Map()
  for (const f of findings) {
    const key = fingerprintOf(f)
    const g = groups.get(key)
    if (!g) {
      groups.set(key, { ...f, fingerprint: key, lenses: f.lens ? [String(f.lens)] : [], notes: [...f.notes] })
      continue
    }
    if (f.lens && !g.lenses.includes(String(f.lens))) g.lenses.push(String(f.lens))
    for (const n of f.notes) if (!g.notes.includes(n)) g.notes.push(n)
    const better = RANK[f.severity] > RANK[g.severity]
    const other = better ? { summary: g.summary, lens: g.lens } : f
    if (better) {
      const keep = { lenses: g.lenses, notes: g.notes }
      Object.assign(g, f, keep, { fingerprint: key })
    }
    if (present(other.summary) && squash(other.summary) !== squash(g.summary ?? "")) {
      const note = `also: ${other.summary}${other.lens ? ` (${other.lens})` : ""}`
      if (!g.notes.includes(note)) g.notes.push(note)
    }
    g.confidence = Math.max(Number(g.confidence) || 0, Number(f.confidence) || 0) || g.confidence
    for (const k of ["quote", "trigger", "trace", "guards_checked", "fix"]) {
      if (!present(g[k]) && present(f[k])) g[k] = f[k]
    }
  }
  return [...groups.values()].sort(
    (a, b) => RANK[b.severity] - RANK[a.severity] || String(a.path).localeCompare(String(b.path)) || a.line - b.line,
  )
}

export function gate(text, { repo = process.cwd(), source = "input", readFile } = {}) {
  const parsed = parseFindings(text, source)
  const dropped = []
  const verified = []
  for (const f of parsed.findings) {
    const r = verifyFinding(f, repo, readFile)
    if (r.dropped) dropped.push({ ...r.finding, reason: r.dropped })
    else verified.push(r.finding)
  }
  const findings = mergeFindings(verified)
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]))
  return { findings, dropped, counts, noFindings: parsed.noFindings, malformed: parsed.malformed, ignored: parsed.ignored }
}

export function formatReport(result, { secondModel, readers } = {}) {
  const out = []
  out.push("Review gate")
  if (readers) out.push(`Readers: ${readers}`)
  out.push(`Second model: ${secondModel && String(secondModel).trim() ? secondModel : "unavailable (not reported to review-gate)"}`)
  const total = result.findings.length
  out.push(`Findings: ${total} (Critical ${result.counts.Critical}, Important ${result.counts.Important}, Minor ${result.counts.Minor}); dropped ${result.dropped.length}; NO FINDINGS from ${result.noFindings} reader(s)`)
  for (const sev of SEVERITIES) {
    const list = result.findings.filter((f) => f.severity === sev)
    out.push(`${sev}:${list.length ? "" : " none"}`)
    for (const f of list) {
      const parts = [`  - ${f.path}:${f.line} - ${f.summary ?? "(no summary)"}`]
      if (present(f.trigger)) parts.push(`Trigger: ${f.trigger}`)
      if (present(f.fix)) parts.push(`Fix: ${f.fix}`)
      let line = parts.join(". ")
      const tags = []
      if (f.lenses.length) tags.push(`${f.lenses.length > 1 ? "confirmed by" : "lens"}: ${f.lenses.join("+")}`)
      if (f.confidence !== undefined) tags.push(`confidence ${f.confidence}`)
      if (tags.length) line += ` [${tags.join("; ")}]`
      out.push(line)
      if (present(f.quote)) out.push(`      quote: ${squash(f.quote)}`)
      for (const n of f.notes) out.push(`      note: ${n}`)
    }
  }
  if (result.dropped.length) {
    out.push(`Dropped: ${result.dropped.length}`)
    for (const d of result.dropped) out.push(`  - ${d.path ?? "?"}:${d.line ?? "?"} (${d.severity ?? "?"}) - ${d.reason}`)
  }
  if (result.malformed.length) {
    out.push(`Malformed input: ${result.malformed.length}`)
    for (const m of result.malformed) out.push(`  - ${m.source}: ${m.error}`)
  }
  if (total === 0 && result.malformed.length === 0) out.push("Result: NO FINDINGS")
  return out.join("\n")
}

function usage() {
  return "Usage: node review-gate.mjs [--repo <dir>] [--second-model \"<status>\"] [--readers \"<list>\"] [--json] [file.jsonl ...]"
}

export function parseArgs(argv) {
  const opts = { files: [], repo: process.cwd(), secondModel: undefined, readers: undefined, json: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "-h" || a === "--help") opts.help = true
    else if (a === "--json") opts.json = true
    else if (a === "--repo" || a === "--second-model" || a === "--readers") {
      const v = argv[++i]
      if (v === undefined) return { error: `${a} needs a value` }
      if (a === "--repo") opts.repo = v
      else if (a === "--second-model") opts.secondModel = v
      else opts.readers = v
    } else if (a.startsWith("--")) return { error: `unknown option ${a}` }
    else opts.files.push(a)
  }
  return opts
}

export function main(argv, { stdin = "", stdout = (s) => process.stdout.write(s), stderr = (s) => process.stderr.write(s) } = {}) {
  const opts = parseArgs(argv)
  if (opts.error) { stderr(`${opts.error}\n${usage()}\n`); return 2 }
  if (opts.help) { stdout(usage() + "\n"); return 0 }
  let text = ""
  if (opts.files.length) {
    for (const f of opts.files) {
      try { text += fs.readFileSync(f, "utf8") + "\n" } catch { stderr(`cannot read ${f}\n`); return 2 }
    }
  } else text = stdin
  const source = opts.files.length === 1 ? path.basename(opts.files[0]) : "input"
  const result = gate(text, { repo: opts.repo, source })
  if (opts.json) {
    const secondModel = opts.secondModel ?? "unavailable (not reported to review-gate)"
    stdout(JSON.stringify({ secondModel, readers: opts.readers ?? null, ...result }, null, 2) + "\n")
  } else stdout(formatReport(result, { secondModel: opts.secondModel, readers: opts.readers }) + "\n")
  if (result.malformed.length) return 2
  return result.counts.Critical > 0 ? 1 : 0
}

const invoked = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (invoked) {
  const argv = process.argv.slice(2)
  const opts = parseArgs(argv)
  const run = (stdin) => { process.exitCode = main(argv, { stdin }) }
  if (!opts.error && !opts.help && opts.files.length === 0 && !process.stdin.isTTY) {
    let buf = ""
    process.stdin.setEncoding("utf8")
    process.stdin.on("data", (d) => (buf += d))
    process.stdin.on("end", () => run(buf))
  } else run("")
}
