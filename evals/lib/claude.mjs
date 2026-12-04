// Spawn `claude -p ... --output-format stream-json --verbose` with a hermetic env and a timeout,
// stream stdout to a transcript file, and return the parsed summary. Zero dependencies.

import { spawn, execFileSync } from "node:child_process"
import fs from "node:fs"
import { parseLines, summarize } from "./stream.mjs"

export function claudeVersion(bin = process.env.CLAUDE_BIN || "claude") {
  try { return execFileSync(bin, ["--version"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() } catch { return null }
}

/**
 * runClaude({ prompt, args, cwd, env, transcript, timeoutMs })
 * `args` are extra CLI flags (placed before the prompt's own -p). Resolves with
 * { exitCode, timedOut, ms, summary, stderrTail }.
 */
export function runClaude({ prompt, args = [], cwd, env, transcript, timeoutMs = 300000, bin = process.env.CLAUDE_BIN || "claude" }) {
  return new Promise((resolve) => {
    const argv = ["-p", prompt, "--output-format", "stream-json", "--verbose", ...args]
    const out = fs.createWriteStream(transcript)
    const started = Date.now()
    let stderr = ""
    let timedOut = false
    const child = spawn(bin, argv, { cwd, env, stdio: ["ignore", "pipe", "pipe"] })
    child.stdout.pipe(out)
    child.stderr.on("data", (d) => { stderr = (stderr + d.toString()).slice(-4000) })
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGTERM"); setTimeout(() => child.kill("SIGKILL"), 5000) }, timeoutMs)
    child.on("close", (code) => {
      clearTimeout(timer)
      out.end(() => {
        const { events } = parseLines(fs.readFileSync(transcript, "utf8"))
        resolve({ exitCode: code, timedOut, ms: Date.now() - started, summary: summarize(events), stderrTail: stderr.trim().split("\n").slice(-5).join("\n") })
      })
    })
    child.on("error", (err) => {
      clearTimeout(timer)
      out.end(() => resolve({ exitCode: -1, timedOut, ms: Date.now() - started, summary: summarize([]), stderrTail: String(err) }))
    })
  })
}

/** Running spend guard shared by the runners. */
export class Budget {
  constructor(capUsd) { this.cap = capUsd; this.spent = 0 }
  add(usd) { if (Number.isFinite(usd)) this.spent += usd }
  get exhausted() { return this.spent >= this.cap }
}
