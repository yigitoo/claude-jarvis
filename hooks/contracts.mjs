#!/usr/bin/env node
// superskill skill contracts - Stop hook, on by default (SUPERSKILL_CONTRACTS=off disables it).
//
// A skill can declare, in its SKILL.md frontmatter, marker lines its final report must carry:
//
//   contract: "Readers dispatched:, Second model:, Verdict:"
//
// (one line, comma-separated, so the plain frontmatter parsers in scripts/ cope; a YAML block
// list of `- "marker"` lines under `contract:` is read too). When the model tries to stop after
// such a skill was loaded this session and its final output lacks a marker, the hook blocks the
// stop ONCE, naming what is missing. The next stop for that same skill run is allowed whatever
// it says (fail open), so there are no loops. State is one small JSON file per session in the
// OS temp dir. On any error - bad input, unreadable transcript, unknown format - it allows the
// stop and prints nothing. Zero dependencies, Node >= 18.
//
// Adapted from garrytan/gstack's skill-contract Stop hook (MIT), much reduced: markers only.
//
// Input (stdin, Claude Code Stop hook): {session_id, transcript_path, stop_hook_active,
// last_assistant_message?, cwd, hook_event_name: "Stop"}.
// Output to block: {"decision":"block","reason":"..."} on stdout, exit 0. Allow: no output.

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN = "superskill"

// ---------------------------------------------------------------------------------------
// Frontmatter
// ---------------------------------------------------------------------------------------

const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, "$2").trim()

// Returns the contract markers declared in a SKILL.md text, or [] when there is none.
export function parseContract(text) {
  if (typeof text !== "string") return []
  const src = text.replace(/\r\n/g, "\n")
  if (!src.startsWith("---\n")) return []
  const end = src.indexOf("\n---", 4)
  if (end < 0) return []
  const lines = src.slice(4, end).split("\n")
  const i = lines.findIndex((l) => /^contract:/.test(l))
  if (i < 0) return []
  const inline = lines[i].replace(/^contract:\s*/, "").trim()
  if (inline) {
    const body = unquote(inline).replace(/^\[(.*)\]$/, "$1")
    return body.split(",").map(unquote).filter(Boolean)
  }
  const out = []
  for (const l of lines.slice(i + 1)) {
    const m = l.match(/^\s+-\s+(.*)$/)
    if (!m) break
    const v = unquote(m[1])
    if (v) out.push(v)
  }
  return out
}

// ---------------------------------------------------------------------------------------
// Transcript
// ---------------------------------------------------------------------------------------

export function readTranscript(file) {
  const raw = fs.readFileSync(file, "utf8")
  const entries = []
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue
    try { entries.push(JSON.parse(line)) } catch { /* a torn last line is fine */ }
  }
  const msgs = entries.filter((e) => e && (e.type === "user" || e.type === "assistant") && e.message)
  if (!msgs.length) throw new Error("no user or assistant records in transcript")
  return entries
}

const contentBlocks = (e) => {
  const c = e?.message?.content
  if (typeof c === "string") return [{ type: "text", text: c }]
  return Array.isArray(c) ? c : []
}

// Strips the plugin prefix; returns null for another plugin's skill.
export function skillName(raw) {
  if (typeof raw !== "string") return null
  const s = raw.trim().replace(/^\//, "").split(/\s/)[0]
  if (!s) return null
  const i = s.indexOf(":")
  if (i < 0) return { name: s, prefixed: false }
  if (s.slice(0, i) !== PLUGIN) return null
  return { name: s.slice(i + 1), prefixed: true }
}

// Skill loads on the main thread, in order: Skill tool calls and typed /superskill:<name> commands.
export function skillRuns(entries) {
  const runs = []
  entries.forEach((e, index) => {
    if (!e || e.isSidechain) return
    if (e.type === "assistant") {
      for (const b of contentBlocks(e)) {
        if (b?.type === "tool_use" && b.name === "Skill") {
          const n = skillName(b.input?.skill ?? b.input?.name)
          if (n) runs.push({ ...n, id: b.id || `${e.uuid ?? "x"}:${index}`, index })
        }
      }
    } else if (e.type === "user") {
      for (const b of contentBlocks(e)) {
        if (b?.type !== "text" || typeof b.text !== "string") continue
        const m = b.text.match(/<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/)
        const n = m && skillName(m[1])
        if (n && n.prefixed) runs.push({ ...n, id: e.uuid || `cmd:${index}`, index })
      }
    }
  })
  return runs
}

// The final assistant output: main-thread assistant text after the last real user prompt or
// tool result (the last contiguous assistant stretch of the turn).
export function finalText(entries) {
  let last = -1
  entries.forEach((e, i) => { if (e && !e.isSidechain && e.type === "user") last = i })
  const parts = []
  for (const e of entries.slice(last + 1)) {
    if (!e || e.isSidechain || e.type !== "assistant") continue
    for (const b of contentBlocks(e)) if (b?.type === "text" && typeof b.text === "string") parts.push(b.text)
  }
  return parts.join("\n")
}

// Main-thread Agent/Task dispatches launched in the background whose completion notice has
// not arrived yet. Stopping to wait for them is not a finished run.
export function pendingAgents(entries) {
  const launched = new Map()
  const textOf = (e) => contentBlocks(e).map((b) => (b?.type === "text" ? b.text : typeof b?.content === "string" ? b.content : "")).join("\n")
  for (const e of entries) {
    if (!e || e.isSidechain) continue
    if (e.type === "assistant") {
      for (const b of contentBlocks(e)) if (b?.type === "tool_use" && (b.name === "Agent" || b.name === "Task") && b.id) launched.set(b.id, { async: false, agentId: null })
    } else if (e.type === "user") {
      for (const b of contentBlocks(e)) {
        if (b?.type !== "tool_result" || !launched.has(b.tool_use_id)) continue
        const body = Array.isArray(b.content) ? b.content.map((c) => c?.text ?? "").join("\n") : String(b.content ?? "")
        const r = e.toolUseResult
        const isAsync = Boolean(r?.isAsync || r?.status === "async_launched" || /^Async agent launched/m.test(body))
        launched.set(b.tool_use_id, { async: isAsync, agentId: r?.agentId ?? body.match(/agentId:\s*([A-Za-z0-9_-]+)/)?.[1] ?? null })
      }
      const t = textOf(e)
      if (t.includes("<task-notification>")) {
        for (const [id, v] of launched) {
          if (t.includes(`<tool-use-id>${id}</tool-use-id>`) || (v.agentId && t.includes(`<task-id>${v.agentId}</task-id>`))) launched.set(id, { ...v, async: false })
        }
      }
    }
  }
  return [...launched].filter(([, v]) => v.async).map(([id]) => id)
}

// ---------------------------------------------------------------------------------------
// Skill lookup
// ---------------------------------------------------------------------------------------

export function skillFileCandidates(run, { pluginRoot, projectDir, home } = {}) {
  const safe = /^[a-z0-9][a-z0-9-]*$/.test(run.name)
  if (!safe) return []
  if (run.prefixed) return [path.join(pluginRoot, "skills", run.name, "SKILL.md")]
  // Unprefixed names are only ours when installed as a skill folder (install.sh); the CLI's
  // own built-in skills (it ships a `code-review`) have no SKILL.md there and are skipped.
  const out = []
  if (projectDir) out.push(path.join(projectDir, ".claude", "skills", run.name, "SKILL.md"))
  if (home) out.push(path.join(home, ".claude", "skills", run.name, "SKILL.md"))
  return out
}

function loadContract(run, opts) {
  for (const f of skillFileCandidates(run, opts)) {
    try {
      const markers = parseContract(fs.readFileSync(f, "utf8"))
      return markers
    } catch { /* try the next location */ }
  }
  return []
}

// ---------------------------------------------------------------------------------------
// State: one JSON file per session, {runs: {<run id>: "met" | "blocked" | "miss"}}
// ---------------------------------------------------------------------------------------

export function stateFile(sessionId, dir = path.join(os.tmpdir(), "superskill-contracts")) {
  const id = String(sessionId || "no-session").replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 120)
  return path.join(dir, `${id}.json`)
}

function readState(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8"))
    return s && typeof s.runs === "object" && s.runs ? s : { runs: {} }
  } catch { return { runs: {} } }
}

function writeState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 })
  fs.renameSync(tmp, file)
}

// ---------------------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------------------

export function blockReason(skill, missing) {
  const list = missing.map((m) => `\`${m}\``).join(", ")
  return [
    `superskill contract (${skill}): your final message is missing ${list}.`,
    `The ${skill} skill requires these lines in its final report.`,
    `If you skipped a step the skill requires (for example the reader panel in code-review), do it now,`,
    `then end with the full report including each line. If a step truly did not run, print the line`,
    `with the honest reason (for example \`Second model: unavailable (<why>)\`), never a made-up value.`,
    `This blocks once.`,
  ].join(" ")
}

// Pure decision over parsed input. Returns {block: false} or {block: true, reason}; mutates state.
// A short final message that ends on a question is a pause for the user, not a finished run;
// so is a stop while background readers are still running. Neither is checked (nor recorded),
// so the run is checked at a later stop.
export function isQuestion(text) {
  const t = String(text ?? "").trim()
  if (!t || t.length > 600) return false
  const lastLine = t.split("\n").filter((l) => l.trim()).pop() ?? ""
  return /\?\s*\**\s*$/.test(lastLine)
}

export function decide({ entries, lastMessage, state, contractFor }) {
  const runs = skillRuns(entries)
  // Latest run of each skill only.
  const latest = new Map()
  for (const r of runs) latest.set(r.name, r)
  const final = finalText(entries)
  const text = [final, typeof lastMessage === "string" ? lastMessage : ""].join("\n")
  const blocks = []
  const pausing = isQuestion(typeof lastMessage === "string" && lastMessage.trim() ? lastMessage : final) || pendingAgents(entries).length > 0
  for (const run of latest.values()) {
    const prior = state.runs[run.id]
    if (prior === "met" || prior === "miss" || prior === "met_after_block") continue
    const markers = contractFor(run)
    if (!markers.length) continue
    const missing = markers.filter((m) => !text.includes(m))
    if (prior === "blocked") { state.runs[run.id] = missing.length ? "miss" : "met_after_block"; continue }
    if (!missing.length) { state.runs[run.id] = "met"; continue }
    if (pausing) continue
    state.runs[run.id] = "blocked"
    blocks.push(blockReason(run.name, missing))
  }
  return blocks.length ? { block: true, reason: blocks.join("\n") } : { block: false }
}

export function run(input, env = process.env) {
  if (String(env.SUPERSKILL_CONTRACTS ?? "").toLowerCase() === "off") return null
  const payload = JSON.parse(input)
  if (!payload || typeof payload !== "object") return null
  if (!payload.transcript_path) return null
  const entries = readTranscript(payload.transcript_path)
  const file = stateFile(payload.session_id, env.SUPERSKILL_CONTRACTS_STATE_DIR || path.join(os.tmpdir(), "superskill-contracts"))
  const state = readState(file)
  const opts = {
    pluginRoot: env.CLAUDE_PLUGIN_ROOT || path.resolve(HERE, ".."),
    projectDir: env.CLAUDE_PROJECT_DIR || payload.cwd,
    home: env.HOME || os.homedir(),
  }
  const result = decide({
    entries,
    lastMessage: payload.last_assistant_message,
    state,
    contractFor: (r) => loadContract(r, opts),
  })
  // Claude Code says a Stop hook already continued this turn: never block twice in a row.
  if (result.block && payload.stop_hook_active) {
    for (const [id, v] of Object.entries(state.runs)) if (v === "blocked") state.runs[id] = "miss"
    writeState(file, state)
    return null
  }
  writeState(file, state)
  return result.block ? JSON.stringify({ decision: "block", reason: result.reason }) : null
}

async function main() {
  let input = ""
  for await (const chunk of process.stdin) input += chunk
  const out = run(input)
  if (out) process.stdout.write(out)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {}).finally(() => { process.exitCode = 0 })
}
