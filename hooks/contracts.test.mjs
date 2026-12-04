// Tests for hooks/contracts.mjs (node --test). Fixture transcripts are written to a temp dir;
// a fixture plugin root holds a SKILL.md with a contract, so the tests do not depend on the
// wording of the real skills (one test checks the real skills declare their contracts).
import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseContract, skillRuns, finalText, isQuestion, pendingAgents } from "./contracts.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HOOK = path.join(HERE, "contracts.mjs")
const MARKERS = ["Readers dispatched:", "Second model:", "Verdict:"]

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "superskill-contracts-test-"))
const pluginRoot = path.join(tmp, "plugin")
const stateDir = path.join(tmp, "state")
const home = path.join(tmp, "home")
fs.mkdirSync(path.join(pluginRoot, "skills", "code-review"), { recursive: true })
fs.mkdirSync(path.join(pluginRoot, "skills", "tutoring"), { recursive: true })
fs.mkdirSync(home, { recursive: true })
fs.writeFileSync(path.join(pluginRoot, "skills", "code-review", "SKILL.md"),
  `---\nname: code-review\ndescription: Use when reviewing.\ncontract: "${MARKERS.join(", ")}"\n---\n\n# Code Review\n`)
fs.writeFileSync(path.join(pluginRoot, "skills", "tutoring", "SKILL.md"),
  `---\nname: tutoring\ndescription: Use when teaching.\n---\n\n# Tutoring\n`)

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))

let n = 0
const user = (text) => ({ type: "user", isSidechain: false, uuid: `u${++n}`, message: { role: "user", content: text } })
const toolResult = (id) => ({ type: "user", isSidechain: false, uuid: `r${++n}`, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] } })
const skill = (name, id = `toolu_skill_${++n}`) => ({ type: "assistant", isSidechain: false, uuid: `a${++n}`, message: { role: "assistant", content: [{ type: "tool_use", id, name: "Skill", input: { skill: name } }] } })
const say = (text, extra = {}) => ({ type: "assistant", isSidechain: false, uuid: `a${++n}`, ...extra, message: { role: "assistant", content: [{ type: "text", text }] } })

const FULL_REPORT = "Review: feature (a1..b2)\nReaders dispatched: 3 (correctness+tests, security, adversarial)\nSecond model: unavailable (codex not installed)\nVerdict: CHANGES_REQUESTED"
const SHORT_REPORT = "Looks fine overall. One bug at src/a.ts:12 - off by one."

function writeTranscript(entries) {
  const file = path.join(tmp, `t-${++n}.jsonl`)
  fs.writeFileSync(file, entries.map((e) => JSON.stringify(e)).join("\n") + "\n")
  return file
}

function runHook(payload, env = {}) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: home, CLAUDE_PLUGIN_ROOT: pluginRoot, SUPERSKILL_CONTRACTS_STATE_DIR: stateDir, ...env },
  })
  assert.equal(r.status, 0, `hook exited ${r.status}: ${r.stderr}`)
  return r.stdout.trim() ? JSON.parse(r.stdout) : null
}

const reviewSession = (final) => [user("review this PR"), skill("superskill:code-review", "toolu_cr1"), toolResult("toolu_cr1"), say(final)]
let sid = 0
const payloadFor = (entries, extra = {}) => ({
  hook_event_name: "Stop", session_id: `sess-${++sid}`, transcript_path: writeTranscript(entries), stop_hook_active: false, cwd: tmp, ...extra,
})

test("blocks when a contract marker is missing, naming the missing markers", () => {
  const out = runHook(payloadFor(reviewSession(SHORT_REPORT)))
  assert.equal(out?.decision, "block")
  for (const m of MARKERS) assert.match(out.reason, new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  assert.match(out.reason, /code-review/)
  assert.match(out.reason, /blocks once/)
})

test("names only the markers that are missing", () => {
  const out = runHook(payloadFor(reviewSession("Readers dispatched: 2 (correctness, adversarial)\nVerdict: APPROVED")))
  assert.equal(out?.decision, "block")
  assert.match(out.reason, /Second model:/)
  assert.doesNotMatch(out.reason, /Readers dispatched:/)
})

test("allows the stop when every marker is present", () => {
  assert.equal(runHook(payloadFor(reviewSession(FULL_REPORT))), null)
})

test("reads last_assistant_message from the payload when the transcript lags", () => {
  const entries = [user("review this PR"), skill("superskill:code-review", "toolu_lag"), toolResult("toolu_lag")]
  assert.equal(runHook(payloadFor(entries, { last_assistant_message: FULL_REPORT })), null)
})

test("fails open on the second stop of the same session (no loops)", () => {
  const p = payloadFor(reviewSession(SHORT_REPORT))
  assert.equal(runHook(p)?.decision, "block")
  assert.equal(runHook({ ...p, stop_hook_active: true }), null)
  // Even if Claude Code did not flag stop_hook_active, the state file allows it.
  assert.equal(runHook(p), null)
  const state = JSON.parse(fs.readFileSync(path.join(stateDir, `${p.session_id}.json`), "utf8"))
  assert.equal(state.runs.toolu_cr1, "miss")
})

test("records met_after_block when the second stop carries the markers", () => {
  const p = payloadFor(reviewSession(SHORT_REPORT))
  assert.equal(runHook(p)?.decision, "block")
  const fixed = [...reviewSession(SHORT_REPORT), user("Stop hook feedback: ..."), say(FULL_REPORT)]
  fs.writeFileSync(p.transcript_path, fixed.map((e) => JSON.stringify(e)).join("\n") + "\n")
  assert.equal(runHook({ ...p, stop_hook_active: true }), null)
  const state = JSON.parse(fs.readFileSync(path.join(stateDir, `${p.session_id}.json`), "utf8"))
  assert.equal(state.runs.toolu_cr1, "met_after_block")
})

test("a new load of the skill is a new run and is checked again", () => {
  const p = payloadFor(reviewSession(SHORT_REPORT))
  assert.equal(runHook(p)?.decision, "block")
  assert.equal(runHook(p), null)
  const again = [...reviewSession(SHORT_REPORT), user("review the next one"), skill("superskill:code-review", "toolu_cr2"), toolResult("toolu_cr2"), say(SHORT_REPORT)]
  fs.writeFileSync(p.transcript_path, again.map((e) => JSON.stringify(e)).join("\n") + "\n")
  assert.equal(runHook(p)?.decision, "block")
})

test("fails open on a bad transcript", () => {
  const garbage = path.join(tmp, "garbage.jsonl")
  fs.writeFileSync(garbage, "not json\n{\"type\":\"summary\"}\n")
  assert.equal(runHook({ session_id: "bad-1", transcript_path: garbage, stop_hook_active: false }), null)
  assert.equal(runHook({ session_id: "bad-2", transcript_path: path.join(tmp, "missing.jsonl"), stop_hook_active: false }), null)
  assert.equal(runHook("{not json"), null)
  assert.equal(runHook(""), null)
  assert.equal(runHook({ session_id: "bad-3" }), null)
})

test("allows the stop when no skill with a contract was invoked", () => {
  assert.equal(runHook(payloadFor([user("hi"), say("hello")])), null)
  assert.equal(runHook(payloadFor([user("teach me"), skill("superskill:tutoring"), toolResult("x"), say("Lesson 1")])), null)
  // Another plugin's skill of the same name is not ours.
  assert.equal(runHook(payloadFor([user("review"), skill("other:code-review"), toolResult("x"), say(SHORT_REPORT)])), null)
  // An unprefixed name with no installed skill folder is the CLI's built-in skill, not ours.
  assert.equal(runHook(payloadFor([user("review"), skill("code-review"), toolResult("x"), say(SHORT_REPORT)])), null)
})

test("an unprefixed name installed in ~/.claude/skills is checked", () => {
  const dir = path.join(home, ".claude", "skills", "code-review")
  fs.mkdirSync(dir, { recursive: true })
  fs.copyFileSync(path.join(pluginRoot, "skills", "code-review", "SKILL.md"), path.join(dir, "SKILL.md"))
  try {
    assert.equal(runHook(payloadFor([user("review"), skill("code-review"), toolResult("x"), say(SHORT_REPORT)]))?.decision, "block")
  } finally { fs.rmSync(path.join(home, ".claude"), { recursive: true, force: true }) }
})

test("SUPERSKILL_CONTRACTS=off disables the hook", () => {
  assert.equal(runHook(payloadFor(reviewSession(SHORT_REPORT)), { SUPERSKILL_CONTRACTS: "off" }), null)
})

test("a short clarifying question is not blocked and not recorded", () => {
  const p = payloadFor(reviewSession("Which branch should I review, main or release?"))
  assert.equal(runHook(p), null)
  const state = JSON.parse(fs.readFileSync(path.join(stateDir, `${p.session_id}.json`), "utf8"))
  assert.equal(state.runs.toolu_cr1, undefined)
})

const agentCall = (id) => ({ type: "assistant", isSidechain: false, uuid: `a${++n}`, message: { role: "assistant", content: [{ type: "tool_use", id, name: "Agent", input: { description: "reader" } }] } })
const asyncLaunched = (id, agentId) => ({ type: "user", isSidechain: false, uuid: `r${++n}`, toolUseResult: { isAsync: true, status: "async_launched", agentId },
  message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text: `Async agent launched successfully.\nagentId: ${agentId}` }] }] } })
const notice = (id, agentId) => user(`<task-notification>\n<task-id>${agentId}</task-id>\n<tool-use-id>${id}</tool-use-id>\n<status>completed</status>\n</task-notification>`)

test("a stop while background readers are still running is deferred, then checked once they report", () => {
  const waiting = [user("review"), skill("superskill:code-review", "toolu_bg"), toolResult("toolu_bg"), agentCall("toolu_r1"), asyncLaunched("toolu_r1", "ag1"), say("Waiting on the readers.")]
  assert.deepEqual(pendingAgents(waiting), ["toolu_r1"])
  const p = payloadFor(waiting)
  assert.equal(runHook(p), null)
  const back = [...waiting, notice("toolu_r1", "ag1"), say(SHORT_REPORT)]
  assert.deepEqual(pendingAgents(back), [])
  fs.writeFileSync(p.transcript_path, back.map((e) => JSON.stringify(e)).join("\n") + "\n")
  assert.equal(runHook(p)?.decision, "block")
})

test("subagent (sidechain) records are ignored", () => {
  const entries = [user("review"), skill("superskill:code-review", "toolu_s"), toolResult("toolu_s"), say(FULL_REPORT, { isSidechain: true }), say(SHORT_REPORT)]
  assert.equal(runHook(payloadFor(entries))?.decision, "block")
})

test("parseContract reads the inline comma list and a block list", () => {
  assert.deepEqual(parseContract(`---\nname: x\ncontract: "A:, B:, C:"\n---\n`), ["A:", "B:", "C:"])
  assert.deepEqual(parseContract(`---\nname: x\ncontract:\n  - "A:"\n  - B:\nother: 1\n---\n`), ["A:", "B:"])
  assert.deepEqual(parseContract(`---\nname: x\n---\ncontract: "A:"\n`), [])
  assert.deepEqual(parseContract("no frontmatter"), [])
})

test("helpers: skillRuns, finalText, isQuestion", () => {
  const entries = [user("x"), skill("superskill:code-review", "t1"), toolResult("t1"), say("part one"), say("part two")]
  assert.deepEqual(skillRuns(entries).map((r) => r.name), ["code-review"])
  assert.equal(finalText(entries), "part one\npart two")
  assert.equal(isQuestion("Which branch?"), true)
  assert.equal(isQuestion(FULL_REPORT), false)
  assert.equal(isQuestion("x".repeat(700) + "\nWant me to fix these?"), false)
})

test("the real code-review and shipping-releases skills declare contracts", () => {
  const read = (s) => fs.readFileSync(path.join(HERE, "..", "skills", s, "SKILL.md"), "utf8")
  assert.deepEqual(parseContract(read("code-review")), MARKERS)
  assert.deepEqual(parseContract(read("shipping-releases")), ["Check record:"])
})
