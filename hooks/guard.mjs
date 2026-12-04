#!/usr/bin/env node
// superskill destructive-command guard - OPT-IN PreToolUse hook for the Bash tool.
// Reads the hook input JSON on stdin; for a risky command prints a PreToolUse decision
// ({"hookSpecificOutput":{"permissionDecision":"deny"|"ask", ...}}); otherwise prints nothing
// and exits 0 so the normal permission flow applies. No dependencies, Node >= 18.
//
// Mode (env SUPERSKILL_GUARD): "tiered" (default: catastrophic -> deny, risky -> ask),
// "ask" (everything asks), "deny" (everything denies), "off" (disabled).
// Self-test: node guard.mjs --test "<command>"   (prints the decision; no stdin needed)
//
// Conservative by design: it catches common footguns, it is not a sandbox. Use permission
// deny rules (permissions.deny) for hard guarantees.

import { execFileSync } from "node:child_process"

const MODE = (process.env.SUPERSKILL_GUARD ?? "tiered").toLowerCase()

// ---- shell-ish tokenizer: words + operators, honoring quotes; good enough for matching ----
function tokenize(cmd) {
  const segments = [[]]
  let cur = ""
  let has = false
  let q = null
  const push = () => { if (has) segments.at(-1).push(cur); cur = ""; has = false }
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]
    if (q) {
      if (c === q) q = null
      else if (c === "\\" && q === '"' && i + 1 < cmd.length) cur += cmd[++i]
      else cur += c
      continue
    }
    if (c === "'" || c === '"') { q = c; has = true; continue }
    if (c === "\\" && i + 1 < cmd.length) { cur += cmd[++i]; has = true; continue }
    if (/\s/.test(c) && c !== "\n") { push(); continue }
    if (c === ";" || c === "&" || c === "|" || c === "\n" || c === "(" || c === ")" || c === "`") {
      push()
      if (segments.at(-1).length) segments.push([])
      continue
    }
    if (c === "$" && cmd[i + 1] === "(") { push(); if (segments.at(-1).length) segments.push([]); i++; continue }
    cur += c
    has = true
  }
  push()
  return segments.filter((s) => s.length)
}

// Drop leading env assignments and wrappers (sudo, env, command, nohup, time, xargs ...).
function stripPrefix(words) {
  const w = [...words]
  const WRAP = new Set(["sudo", "doas", "env", "command", "builtin", "nohup", "time", "nice", "exec", "xargs"])
  while (w.length) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) { w.shift(); continue }
    if (WRAP.has(w[0])) {
      w.shift()
      while (w.length && w[0].startsWith("-")) w.shift() // wrapper flags, e.g. sudo -u x (best effort)
      continue
    }
    break
  }
  if (w.length) w[0] = w[0].split("/").pop() // /bin/rm -> rm
  return w
}

const shortFlags = (args) => args.filter((a) => /^-[A-Za-z]+$/.test(a)).join("")
const hasFlag = (args, short, long) => shortFlags(args).includes(short) || args.includes(long)

const HOME_TARGETS = new Set(["/", "/*", "~", "~/", "~/*", "$HOME", "$HOME/", "$HOME/*", "${HOME}", "${HOME}/", "${HOME}/*", "/home", "/home/*", "/Users", "/Users/*", "/root", "C:\\", "C:/"])
const CWD_TARGETS = new Set(["*", ".", "./", "./*", "..", "../", "../*", ".*"])

function checkSegment(words, ctx) {
  const w = stripPrefix(words)
  if (!w.length) return null
  const [cmd, ...args] = w

  if (cmd === "rm") {
    const recursive = hasFlag(args, "r", "--recursive") || shortFlags(args).includes("R")
    const force = hasFlag(args, "f", "--force")
    const targets = args.filter((a) => !a.startsWith("-"))
    if (args.includes("--no-preserve-root")) return { level: "deny", what: "rm --no-preserve-root", why: "deletes the filesystem root" }
    if (recursive) {
      const bad = targets.find((t) => HOME_TARGETS.has(t))
      if (bad) return { level: "deny", what: `rm -r${force ? "f" : ""} ${bad}`, why: "recursively deletes the root or home directory" }
      const cwdBad = targets.find((t) => CWD_TARGETS.has(t))
      if (cwdBad && force) return { level: "ask", what: `rm -rf ${cwdBad}`, why: "recursively force-deletes everything in the working directory" }
    }
    return null
  }

  if (cmd === "chmod") {
    const recursive = hasFlag(args, "R", "--recursive")
    const mode = args.find((a) => /^0?777$|^a\+rwx$|^ugo\+rwx$/.test(a))
    const target = args.find((a) => HOME_TARGETS.has(a))
    if (recursive && mode && target) return { level: "deny", what: `chmod -R ${mode} ${target}`, why: "makes the whole system or home directory world-writable" }
    return null
  }

  if (cmd === "git") {
    // skip global options: git -C dir, -c k=v, --git-dir=..., --no-pager
    let i = 0
    while (i < args.length && args[i].startsWith("-")) i += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(args[i]) ? 2 : 1
    const sub = args[i]
    const rest = args.slice(i + 1)
    if (sub === "push") {
      const force = rest.some((a) => a === "--force" || a.startsWith("--force-with-lease") || a === "--force-if-includes" || a === "--mirror") || /f/.test(shortFlags(rest))
      const plusRef = rest.find((a) => /^\+/.test(a))
      const positional = rest.filter((a) => !a.startsWith("-"))
      const refs = positional.slice(1) // after the remote
      const protectedRe = /(^|[:+/])(main|master)$/
      if (force || plusRef) {
        const hit = refs.find((r) => protectedRe.test(r)) ?? (plusRef && protectedRe.test(plusRef) ? plusRef : null)
        if (hit) return { level: "ask", what: `git push --force ... ${hit}`, why: "rewrites history on a protected branch (main/master)" }
        if (!refs.length && /^(main|master)$/.test(ctx.branch() ?? "")) return { level: "ask", what: "git push --force (current branch is " + ctx.branch() + ")", why: "rewrites history on a protected branch (main/master)" }
      }
      return null
    }
    if (sub === "reset" && rest.includes("--hard")) return { level: "ask", what: "git reset --hard", why: "discards uncommitted changes irreversibly" }
    if (sub === "clean") {
      const f = shortFlags(rest)
      if ((f.includes("f") || rest.includes("--force")) && (f.includes("d") || f.includes("x") || f.includes("X"))) return { level: "ask", what: `git clean -${f}`, why: "permanently deletes untracked (and possibly ignored) files" }
    }
    return null
  }

  if (cmd === "kubectl" && args.includes("delete")) return { level: "ask", what: `kubectl ${args.slice(0, 4).join(" ")}`, why: "deletes cluster resources" }

  if (cmd === "terraform" || cmd === "tofu" || cmd === "terragrunt") {
    if (args.includes("destroy") || (args.includes("apply") && args.includes("-destroy"))) return { level: "ask", what: `${cmd} destroy`, why: "destroys managed infrastructure" }
  }

  if (cmd === "mkfs" || cmd.startsWith("mkfs.")) return { level: "deny", what: cmd, why: "formats a filesystem" }
  if (cmd === "dd" && args.some((a) => /^of=\/dev\/(sd|nvme|disk|hd|vd|xvd)/.test(a))) return { level: "deny", what: "dd of=/dev/...", why: "overwrites a block device" }
  return null
}

const SQL_RULES = [
  { re: /\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i, what: (m) => `DROP ${m[1].toUpperCase()}`, why: "drops data irreversibly" },
  { re: /\bTRUNCATE\s+(TABLE\s+)?[`"\w.]+/i, what: () => "TRUNCATE", why: "deletes every row in a table" },
]

export function evaluate(command, ctx = { branch: () => null }) {
  const findings = []
  for (const seg of tokenize(command)) {
    const f = checkSegment(seg, ctx)
    if (f) findings.push(f)
  }
  for (const r of SQL_RULES) {
    const m = command.match(r.re)
    if (m) findings.push({ level: "ask", what: r.what(m), why: r.why })
  }
  if (!findings.length) return null
  const level = MODE === "deny" ? "deny" : MODE === "ask" ? "ask" : findings.some((f) => f.level === "deny") ? "deny" : "ask"
  const list = findings.map((f) => `${f.what} (${f.why})`).join("; ")
  const reason = level === "deny"
    ? `superskill guard blocked: ${list}. Do not retry or work around this; if it is truly intended, ask the user to run it themselves.`
    : `superskill guard: ${list}. Confirm this is intended - it is hard or impossible to undo.`
  return { level, reason, findings }
}

function decisionJson(result) {
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: result.level,
      permissionDecisionReason: result.reason,
    },
  })
}

function currentBranch(cwd) {
  let cached
  return () => {
    if (cached !== undefined) return cached
    try {
      cached = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: cwd || process.cwd(), stdio: ["ignore", "pipe", "ignore"], timeout: 2000 }).toString().trim()
    } catch { cached = null }
    return cached
  }
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv[0] === "-h" || argv[0] === "--help") {
    console.log("superskill guard - opt-in PreToolUse hook for Bash. Reads hook JSON on stdin.\n  node guard.mjs --test \"<command>\"   show the decision for a command\n  SUPERSKILL_GUARD=tiered|ask|deny|off   (default tiered)\nSee hooks/README.md.")
    return
  }
  if (MODE === "off") return
  if (argv[0] === "--test") {
    const r = evaluate(argv.slice(1).join(" "), { branch: currentBranch(process.cwd()) })
    console.log(r ? decisionJson(r) : "allow (no decision; normal permission flow)")
    return
  }
  let raw = ""
  for await (const chunk of process.stdin) raw += chunk
  let input
  try { input = JSON.parse(raw) } catch { return } // not our input: stay out of the way
  if (input?.tool_name !== "Bash") return
  const command = input?.tool_input?.command
  if (typeof command !== "string" || !command.trim()) return
  const r = evaluate(command, { branch: currentBranch(input.cwd) })
  if (r) process.stdout.write(decisionJson(r) + "\n")
}

main().catch(() => { /* fail open: a broken guard must not break the session */ })
