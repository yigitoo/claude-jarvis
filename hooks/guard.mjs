#!/usr/bin/env node
// superskill destructive-command guard - PreToolUse hook for the Bash tool, on by default.
// Reads the hook input JSON on stdin; for a risky command prints a PreToolUse decision
// ({"hookSpecificOutput":{"permissionDecision":"deny"|"ask", ...}}); otherwise prints nothing
// and exits 0 so the normal permission flow applies. No dependencies, Node >= 18.
//
// Mode (env SUPERSKILL_GUARD): "tiered" (default: catastrophic -> deny, risky -> ask),
// "ask" (everything asks), "deny" (everything denies), "off" (disabled).
// Self-test: node guard.mjs --test "<command>"   (prints the decision; no stdin needed)
// Extra rules: one regex per line in .claude/superskill-guard-patterns.txt (project) or
// ~/.claude/superskill-guard-patterns.txt (user). They only ADD asks/denies, never remove one.
//
// How it works: a small shell lexer splits the command into simple commands (across &&, ||,
// ;, |, newlines, subshells, $( ), backticks and here-docs), strips wrappers (sudo, env,
// xargs, timeout, npx ...), recurses into bash/sh/zsh -c and eval, then checks each command
// against per-tool rules. Deletes are judged by where they land: scratch paths (/tmp,
// $TMPDIR, mktemp results, build output under cwd) are free, anything else asks, and the
// root, home or a system folder is denied.
//
// Conservative by design: it catches common footguns, it is not a sandbox. Use permission
// deny rules (permissions.deny) for hard guarantees.

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const MODE = (process.env.SUPERSKILL_GUARD ?? "tiered").toLowerCase()
const MAX_NESTING = 6
const PATTERN_FILE = "superskill-guard-patterns.txt"

// ---------------------------------------------------------------------------------------
// Lexer: words (quotes removed), operators, redirections and here-doc bodies.
// Command substitutions stay verbatim inside their word and are also returned in `subs`
// so they can be checked as scripts of their own.
// ---------------------------------------------------------------------------------------

const OPERATOR_RE = /^(&&|\|\||;;&|;;|;&|\|&|[;&|()])/
const REDIRECT_RE = /^(&>>|&>|>>|>\||>&|>|<<<|<<-|<<|<&|<>|<)/
const ANSI_ESCAPES = { n: "\n", t: "\t", r: "\r" }

function closingQuote(src, start, quote) {
  for (let i = start; i < src.length; i++) {
    if (src[i] === "\\" && quote !== "'") i++
    else if (src[i] === quote) return i
  }
  return src.length
}

function closingParen(src, start) {
  let depth = 1
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (c === "\\") i++
    else if (c === "'" || c === '"') i = closingQuote(src, i + 1, c)
    else if (c === "(") depth++
    else if (c === ")" && --depth === 0) return i
  }
  return src.length
}

export function lex(src) {
  const tokens = []
  const subs = []
  const pendingDocs = []
  let cur = ""
  let inWord = false
  let wantDelim = null
  let i = 0

  const append = (s) => { cur += s; inWord = true }
  const endWord = () => {
    if (!inWord) return
    if (wantDelim) { pendingDocs.push({ delim: cur, strip: wantDelim === "<<-" }); wantDelim = null }
    tokens.push({ t: "w", v: cur })
    cur = ""
    inWord = false
  }
  // $( ), <( ), >( ) and backticks; `start` is the first character inside.
  const substitution = (open, start) => {
    const tick = open === "`"
    const end = tick ? closingQuote(src, start, "`") : closingParen(src, start)
    const inner = src.slice(start, end)
    if (!(open === "$(" && inner.startsWith("("))) subs.push(tick ? inner.replace(/\\`/g, "`") : inner) // $(( )) is arithmetic
    append(open + inner + (tick ? "`" : ")"))
    return end + 1
  }
  const readDouble = () => {
    inWord = true
    while (i < src.length && src[i] !== '"') {
      const c = src[i]
      if (c === "\\" && i + 1 < src.length) {
        const next = src[i + 1]
        if (next !== "\n") cur += '$`"\\'.includes(next) ? next : c + next
        i += 2
      } else if (c === "$" && src[i + 1] === "(") i = substitution("$(", i + 2)
      else if (c === "`") i = substitution("`", i + 1)
      else { cur += c; i++ }
    }
    i++
  }
  const readAnsi = () => {
    inWord = true
    while (i < src.length && src[i] !== "'") {
      if (src[i] === "\\" && i + 1 < src.length) { cur += ANSI_ESCAPES[src[i + 1]] ?? src[i + 1]; i += 2 }
      else cur += src[i++]
    }
    i++
  }
  const readDocs = () => {
    for (const doc of pendingDocs.splice(0)) {
      const lines = []
      while (i < src.length) {
        const found = src.indexOf("\n", i)
        const nl = found < 0 ? src.length : found
        const line = src.slice(i, nl)
        i = nl + 1
        if ((doc.strip ? line.replace(/^\t+/, "") : line) === doc.delim) break
        lines.push(line)
      }
      tokens.push({ t: "doc", v: lines.join("\n") })
    }
  }
  const readRedirect = () => {
    if (inWord && /^\d+$/.test(cur)) { cur = ""; inWord = false } // 2>file: the 2 is an fd
    else endWord()
    const op = REDIRECT_RE.exec(src.slice(i, i + 3))[1]
    i += op.length
    const dup = (op === ">&" || op === "<&") && /^\s*(\d+|-)(?=$|[\s;&|)])/.exec(src.slice(i))
    if (dup) { i += dup[0].length; return } // 2>&1 has no file target
    if (op === "<<" || op === "<<-") wantDelim = op
    tokens.push({ t: "redir", v: op })
  }

  while (i < src.length) {
    const c = src[i]
    const next = src[i + 1]
    if (c === "\\") { if (next !== "\n" && next !== undefined) append(next); i += 2 }
    else if (c === "'") { const end = closingQuote(src, i + 1, "'"); append(src.slice(i + 1, end)); i = end + 1 }
    else if (c === "$" && next === "'") { i += 2; readAnsi() }
    else if (c === '"') { i++; readDouble() }
    else if (c === "$" && next === "(") i = substitution("$(", i + 2)
    else if (c === "`") i = substitution("`", i + 1)
    else if ((c === "<" || c === ">") && next === "(") { endWord(); i = substitution(c + "(", i + 2); endWord() }
    else if (c === "(" && inWord && cur.endsWith("=")) { const end = closingParen(src, i + 1); append(src.slice(i, end + 1)); i = end + 1 }
    else if (c === "#" && !inWord) { while (i < src.length && src[i] !== "\n") i++ }
    else if (c === " " || c === "\t" || c === "\r") { endWord(); i++ }
    else if (c === "\n") { endWord(); tokens.push({ t: "op", v: ";" }); i++; readDocs() }
    else if (c === "<" || c === ">" || (c === "&" && next === ">")) readRedirect()
    else if (";&|()".includes(c)) { endWord(); const op = OPERATOR_RE.exec(src.slice(i, i + 3))[1]; tokens.push({ t: "op", v: op }); i += op.length }
    else { append(c); i++ }
  }
  endWord()
  return { tokens, subs }
}

// Group tokens into simple commands: { words, redirects, docs, pipe, scope }.
// `pipe` numbers the pipeline a command belongs to; `scope` lists the enclosing ( ) groups.
export function parse(src) {
  const { tokens, subs } = lex(src)
  const commands = []
  const docQueue = []
  const scope = []
  let groups = 0
  let pipe = 0
  let cmd = null
  let redirOp = null

  const current = () => {
    if (!cmd) { cmd = { words: [], redirects: [], docs: [], pipe, scope: [...scope] }; commands.push(cmd) }
    return cmd
  }
  for (const tok of tokens) {
    if (tok.t === "w") {
      const c = current()
      if (!redirOp) { c.words.push(tok.v); continue }
      c.redirects.push({ op: redirOp, target: tok.v })
      if (redirOp === "<<<") c.docs.push(tok.v)
      else if (redirOp.startsWith("<<")) docQueue.push(c)
      redirOp = null
    } else if (tok.t === "redir") { current(); redirOp = tok.v }
    else if (tok.t === "doc") docQueue.shift()?.docs.push(tok.v)
    else {
      cmd = null
      redirOp = null
      if (tok.v === "(") scope.push(++groups)
      else if (tok.v === ")") scope.pop()
      if (tok.v !== "|" && tok.v !== "|&") pipe++
    }
  }
  return { commands: commands.filter((c) => c.words.length || c.redirects.length), subs }
}

const splitWords = (s) => parse(s).commands[0]?.words ?? []

// ---------------------------------------------------------------------------------------
// Wrappers: strip sudo, env, xargs, timeout, npx ... so the real command is checked.
// ---------------------------------------------------------------------------------------

const ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*\+?=/
const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "do", "done", "while", "until", "!", "{", "}", "coproc"])
// name -> short options that take a value, positional words to skip after the options
const WRAPPERS = {
  sudo: { valued: "ugCDhprtUT" }, doas: { valued: "uC" }, nohup: {}, builtin: {}, time: {},
  exec: { valued: "a" }, nice: { valued: "n" }, ionice: { valued: "cnpt" }, stdbuf: { valued: "ioe" },
  chronic: {}, timeout: { valued: "sk", skip: 1 }, xargs: { valued: "IPnLdEsa", xargs: true },
  npx: { valued: "p" }, bunx: { valued: "p" }, pnpx: { valued: "p" },
}
const SUBCOMMAND_WRAPPERS = { npm: ["exec", "x"], pnpm: ["exec", "dlx"], yarn: ["exec", "dlx"], bundle: ["exec"], uv: ["run"], poetry: ["run"], pipenv: ["run"] }

const baseName = (word) => word.replace(/\\/g, "/").split("/").pop()

function skipOptions(w, valued = "") {
  while (w.length && w[0].startsWith("-") && w[0] !== "-") {
    const opt = w.shift()
    if (opt === "--") break
    if (/^-[A-Za-z]$/.test(opt) && valued.includes(opt[1])) w.shift()
  }
}

function skipEnvOptions(w) {
  while (w.length && w[0].startsWith("-")) {
    const opt = w.shift()
    if (opt === "--") break
    if (["-u", "-C", "--unset", "--chdir"].includes(opt)) w.shift()
    else if (opt === "-S" || opt === "--split-string") w.unshift(...splitWords(w.shift() ?? ""))
    else if (opt.startsWith("--split-string=")) w.unshift(...splitWords(opt.slice("--split-string=".length)))
  }
}

export function unwrap(words) {
  const w = [...words]
  let viaXargs = false
  while (w.length) {
    const name = baseName(w[0])
    const wrapper = WRAPPERS[name]
    if (KEYWORDS.has(w[0]) || ASSIGN_RE.test(w[0])) w.shift()
    else if (name === "env") { w.shift(); skipEnvOptions(w) }
    else if (name === "command") {
      w.shift()
      if (w[0] === "-v" || w[0] === "-V") return { words: [], viaXargs } // lookup only
      skipOptions(w)
    } else if (wrapper) {
      w.shift()
      skipOptions(w, wrapper.valued)
      w.splice(0, wrapper.skip ?? 0)
      viaXargs ||= Boolean(wrapper.xargs)
    } else if (SUBCOMMAND_WRAPPERS[name]?.includes(w[1])) { w.splice(0, 2); skipOptions(w) }
    else if (/^python[\d.]*$/.test(name) && baseName(w[1] ?? "") === "manage.py") w.shift()
    else break
  }
  if (w.length) w[0] = baseName(w[0])
  return { words: w, viaXargs }
}

// ---------------------------------------------------------------------------------------
// Paths: where does a delete land?  "deny" (root, home, system folder), "scratch",
// "inside" (under cwd) or "outside".
// ---------------------------------------------------------------------------------------

const ARTIFACTS = new Set(["node_modules", "dist", "build", ".next", "target", "coverage", ".turbo", ".cache", ".nuxt", ".svelte-kit", ".parcel-cache", "__pycache__", ".pytest_cache"])
const TEMP_ROOTS = ["/tmp", "/var/tmp", "/private/tmp", "/private/var/tmp"]
const TEMP_VARS = new Set(["TMPDIR", "TMP", "TEMP"])
const SYSTEM_DIRS = new Set(["/bin", "/boot", "/dev", "/etc", "/lib", "/lib64", "/opt", "/proc", "/sbin", "/srv", "/sys", "/usr", "/var", "/System", "/Library", "/Applications", "/private", "/private/etc", "/private/var"])
const PERSONAL_DIRS = [".ssh", ".gnupg", ".aws", ".kube", ".config"]
const WINDOWS_ROOT_RE = /^[A-Za-z]:[\\/]?\*?$/
const DISK_RE = /^\/dev\/(r?disk\d|sd[a-z]|nvme\d|hd[a-z]|vd[a-z]|xvd[a-z]|mmcblk\d|md\d|dm-\d|mapper\/)/

const normalize = (p) => path.posix.normalize(p.replace(/\\/g, "/")).replace(/(.)\/+$/, "$1")
const isChildOf = (p, base) => base !== "/" && p.startsWith(base + "/")
const isRelative = (raw) => !/^[/~$]/.test(raw)

function isCatastrophic(p, st) {
  return p === "/" || p === st.home || SYSTEM_DIRS.has(p) ||
    PERSONAL_DIRS.some((d) => p === `${st.home}/${d}`) ||
    (st.home + "/").startsWith(p + "/") // an ancestor of home, e.g. /home or /Users
}

// Expand ~, $HOME, $TMPDIR and mktemp variables. Returns { path, scratch }; path is null
// when it cannot be known (an unknown variable, ~user, unknown cwd).
function expand(raw, st) {
  let m
  if (raw === "~" || raw.startsWith("~/")) return { path: st.home + raw.slice(1), scratch: false }
  if ((m = /^\$(?:HOME\b|\{HOME\})(.*)$/.exec(raw))) return { path: st.home + m[1], scratch: false }
  if ((m = /^\$(?:\{(\w+)\}|(\w+))(.*)$/.exec(raw))) {
    const name = m[1] ?? m[2]
    if (st.tmpVars.has(name)) return { path: null, scratch: true }
    if (TEMP_VARS.has(name)) return { path: st.tmpdir ? st.tmpdir + m[3] : null, scratch: /^\/[^/]/.test(m[3]) }
    return { path: null, scratch: false }
  }
  if (/^\$\(\s*mktemp\b/.test(raw)) return { path: null, scratch: true }
  if (/^[~$]/.test(raw)) return { path: null, scratch: false }
  if (raw.startsWith("/")) return { path: raw, scratch: false }
  return { path: st.cwd ? `${st.cwd}/${raw}` : null, scratch: false }
}

export function classify(raw, st) {
  if (WINDOWS_ROOT_RE.test(raw)) return "deny"
  const { path: p, scratch } = expand(raw, st)
  const full = p && normalize(p)
  if (full) {
    const globParent = /\/\.?\*$/.test(full) ? full.slice(0, full.lastIndexOf("/")) || "/" : null
    if (isCatastrophic(full, st) || (globParent && isCatastrophic(globParent, st))) return "deny"
  }
  if (raw.split(/[\\/]/).includes("..")) return "outside" // a path with .. is never scratch
  if (scratch) return "scratch"
  const tempRoots = st.tmpdir ? [...TEMP_ROOTS, normalize(st.tmpdir)] : TEMP_ROOTS
  if (full && (tempRoots.some((b) => isChildOf(full, b)) || isChildOf(full, `${st.home}/.cache`))) return "scratch"
  const underCwd = full && st.cwd && (full === st.cwd || isChildOf(full, st.cwd))
  const rel = isRelative(raw) ? raw : underCwd ? full.slice(st.cwd.length + 1) : null
  if (rel !== null && rel.split("/").some((part) => ARTIFACTS.has(part))) return "scratch"
  return underCwd ? "inside" : "outside"
}

// ---------------------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------------------

const ask = (what, why) => ({ level: "ask", what, why })
const deny = (what, why) => ({ level: "deny", what, why })

// Split argv into short flags, long flags (name only) and operands; "--" ends options.
function opts(args) {
  const short = new Set()
  const long = new Set()
  const operands = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === "--") { operands.push(...args.slice(i + 1)); break }
    if (a.startsWith("--")) long.add(a.slice(2).split("=")[0])
    else if (/^-[A-Za-z0-9]+$/.test(a)) for (const ch of a.slice(1)) short.add(ch)
    else operands.push(a)
  }
  return { short, long, operands, has: (s, l) => short.has(s) || long.has(l) }
}

const isDryRun = (args) => args.some((a) => /^--dry-?run(=(?!none$).*)?$/.test(a))

// The shared judgment for anything that removes files.
function deleteFindings(tool, targets, recursive, st) {
  if (!targets.length) {
    return recursive && st.viaXargs ? [ask(`xargs ${tool}`, "recursively deletes paths read from stdin")] : []
  }
  const out = []
  for (const t of targets) {
    const kind = classify(t, st)
    if (kind === "deny" && recursive) out.push(deny(`${tool} ${t}`, "recursively deletes the root, home or a system folder"))
    else if (kind === "scratch") continue
    else if (recursive) out.push(ask(`${tool} ${t}`, "recursively deletes files outside the scratch allowlist"))
    else if (kind !== "inside") out.push(ask(`${tool} ${t}`, "deletes files outside the working directory"))
  }
  return out
}

const DISCARD = "discards uncommitted changes irreversibly"
const HISTORY = "rewrites git history"
const DB = "deletes database data irreversibly"
const CLOUD = "deletes cloud or cluster resources"
const DISK = "overwrites a disk or filesystem"
const FIND_EXEC = new Set(["-exec", "-execdir", "-ok", "-okdir"])
const DELETERS = new Set(["rm", "shred", "unlink"])
const ALL_BRANCHES = Symbol("all")

function findRule(args, st) {
  let i = 0
  while (/^-[HLP]$|^-O\d/.test(args[i] ?? "")) i++
  const roots = []
  while (i < args.length && !/^[-(!]/.test(args[i])) roots.push(args[i++])
  const expr = args.slice(i)
  const deletes = expr.includes("-delete") || expr.some((a, k) => FIND_EXEC.has(a) && DELETERS.has(baseName(expr[k + 1] ?? "")))
  return deletes ? deleteFindings("find -delete", roots.length ? roots : ["."], true, st) : []
}

function rsyncRule(args, st) {
  const o = opts(args)
  const deletes = [...o.long].some((l) => l === "del" || l.startsWith("delete"))
  if (!deletes || o.has("n", "dry-run")) return []
  const dest = o.operands.at(-1)
  if (!dest) return []
  if (/^[^/]*:/.test(dest)) return [ask(`rsync --delete ${dest}`, "deletes files on a remote host")]
  return deleteFindings("rsync --delete", [dest], true, st)
}

function pushTarget(ref, st) {
  const r = ref.replace(/^\+/, "")
  const dst = (r.includes(":") ? r.slice(r.indexOf(":") + 1) : r).replace(/^refs\/heads\//, "")
  return dst === "HEAD" || dst === "" ? st.branch() : dst
}

function gitPush(args, st) {
  const o = opts(args)
  if (o.has("n", "dry-run")) return []
  const refs = o.operands.slice(1) // the first operand is the remote
  const out = []
  if (o.has("d", "delete") || refs.some((r) => /^:./.test(r))) out.push(ask("git push --delete", "deletes a branch or tag on the remote"))
  if (o.long.has("prune")) out.push(ask("git push --prune", "deletes remote branches with no local counterpart"))
  if (o.long.has("mirror")) out.push(ask("git push --mirror", "overwrites every ref on the remote"))
  const force = o.has("f", "force")
  const lease = o.long.has("force-with-lease") || o.long.has("force-if-includes")
  const plus = refs.filter((r) => r.startsWith("+"))
  if (!force && !lease && !plus.length) return out
  const forced = force || lease ? refs : plus
  const targets = forced.length ? forced.map((r) => pushTarget(r, st)) : [o.long.has("all") ? ALL_BRANCHES : st.branch()]
  const protectedBranches = new Set(["main", "master", st.defaultBranch()].filter(Boolean))
  const hit = targets.find((t) => t === ALL_BRANCHES || protectedBranches.has(t))
  const hard = force || plus.length > 0
  if (hit) {
    const name = hit === ALL_BRANCHES ? "every branch" : hit
    const why = "rewrites history on the remote default branch"
    out.push(hard ? deny(`git push --force to ${name}`, why) : ask(`git push --force-with-lease to ${name}`, why))
  } else if (hard) {
    const name = targets.find((t) => typeof t === "string")
    out.push(ask(`git push --force${name ? ` to ${name}` : ""}`, "rewrites history on the remote"))
  }
  return out // --force-with-lease to a feature branch is the safe way to update it: allowed
}

function gitCheckout(args) {
  const dd = args.indexOf("--")
  if (dd >= 0 && dd < args.length - 1) return [ask(`git checkout -- ${args.slice(dd + 1).join(" ")}`, DISCARD)]
  const o = opts(dd < 0 ? args : args.slice(0, dd))
  return o.has("f", "force") || o.operands.includes(".") ? [ask("git checkout (discarding changes)", DISCARD)] : []
}

function gitRestore(args) {
  const o = opts(args)
  const stagedOnly = o.has("S", "staged") && !o.has("W", "worktree")
  return stagedOnly ? [] : [ask(`git restore ${o.operands.join(" ")}`.trim(), DISCARD)]
}

const GIT_RULES = {
  push: gitPush,
  checkout: gitCheckout,
  restore: gitRestore,
  reset: (a) => (a.includes("--hard") ? [ask("git reset --hard", DISCARD)] : []),
  switch: (a) => { const o = opts(a); return o.has("f", "force") || o.long.has("discard-changes") ? [ask("git switch --discard-changes", DISCARD)] : [] },
  clean: (a) => { const o = opts(a); return o.has("f", "force") && !o.has("n", "dry-run") ? [ask("git clean -f", "permanently deletes untracked files")] : [] },
  stash: (a) => (["drop", "clear"].includes(a[0]) ? [ask(`git stash ${a[0]}`, "permanently deletes stashed changes")] : []),
  branch: (a) => { const o = opts(a); return o.short.has("D") || (o.has("d", "delete") && o.has("f", "force")) ? [ask("git branch -D", "deletes a branch that may hold unmerged commits")] : [] },
  worktree: (a) => (a[0] === "remove" && opts(a.slice(1)).has("f", "force") ? [ask("git worktree remove --force", "deletes a worktree with uncommitted changes")] : []),
  "filter-branch": () => [ask("git filter-branch", HISTORY)],
  "filter-repo": () => [ask("git filter-repo", HISTORY)],
  reflog: (a) => (a[0] === "expire" && a.some((x) => /^--expire(-unreachable)?=(now|all|0)$/.test(x)) ? [ask("git reflog expire", "removes the way back to lost commits")] : []),
  "update-ref": (a) => (opts(a).has("d", "delete") ? [ask("git update-ref -d", "deletes a ref")] : []),
}

function gitRule(args, st) {
  let i = 0 // skip global options: git -C dir, -c k=v, --git-dir x, --no-pager
  while (i < args.length && args[i].startsWith("-")) i += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(args[i]) ? 2 : 1
  return GIT_RULES[args[i]]?.(args.slice(i + 1), st) ?? []
}

function dockerRule(args) {
  const o = opts(args)
  const ops = o.operands
  const out = []
  if (ops.includes("prune")) out.push(ask(`docker ${ops.slice(0, 2).join(" ")}`, "deletes containers, images, volumes or caches"))
  const rm = ops[0] === "rm" || (ops[0] === "container" && ops[1] === "rm")
  if (rm && (o.has("f", "force") || o.has("v", "volumes"))) out.push(ask("docker rm -f", "force-removes running containers"))
  if (ops[0] === "volume" && ["rm", "remove"].includes(ops[1])) out.push(ask("docker volume rm", "deletes volume data"))
  if (ops[0] === "compose" && ops.includes("down") && o.has("v", "volumes")) out.push(ask("docker compose down -v", "deletes volume data"))
  return out
}

function awsRule(args) {
  if (isDryRun(args)) return []
  const o = opts(args)
  const [service, action] = o.operands
  if (service === "s3" && ((action === "rm" && o.long.has("recursive")) || action === "rb" || (action === "sync" && o.long.has("delete")))) {
    return [ask(`aws s3 ${action}`, "deletes S3 objects or buckets")]
  }
  const verb = o.operands.find((a) => /^(delete|terminate|remove|deregister)-/.test(a))
  return verb ? [ask(`aws ${service} ${verb}`, CLOUD)] : []
}

const operandsInclude = (args, ...words) => opts(args).operands.some((a) => words.includes(a))
const cliDelete = (name) => (args) => (!isDryRun(args) && operandsInclude(args, "delete", "destroy") ? [ask(`${name} delete`, CLOUD)] : [])
const iacDestroy = (name) => (args) => {
  const ops = opts(args).operands
  return ops.includes("destroy") || (ops.includes("apply") && args.includes("-destroy")) ? [ask(`${name} destroy`, "destroys managed infrastructure")] : []
}
const always = (what, why, level = "ask") => () => [{ level, what, why }]

const RULES = {
  rm: (args, st) => {
    const o = opts(args)
    if (o.long.has("no-preserve-root")) return [deny("rm --no-preserve-root", "deletes the filesystem root")]
    const recursive = o.has("r", "recursive") || o.short.has("R")
    return deleteFindings(recursive ? "rm -r" : "rm", o.operands, recursive, st)
  },
  unlink: (args, st) => deleteFindings("unlink", opts(args).operands, false, st),
  shred: (args, st) => {
    const targets = opts(args).operands
    return targets.some((t) => DISK_RE.test(t)) ? [deny("shred /dev/...", DISK)] : deleteFindings("shred", targets, true, st)
  },
  find: findRule,
  rsync: rsyncRule,
  chmod: (args, st) => {
    const o = opts(args)
    const worldWritable = o.operands.some((a) => /^(0?777|a\+rwx|ugo\+rwx)$/.test(a))
    const target = o.operands.find((a) => classify(a, st) === "deny")
    return o.has("R", "recursive") && worldWritable && target ? [deny(`chmod -R 777 ${target}`, "makes the whole system or home directory world-writable")] : []
  },
  tee: (args) => (opts(args).operands.some((t) => DISK_RE.test(t)) ? [deny("tee /dev/...", DISK)] : []),
  dd: (args) => (args.some((a) => a.startsWith("of=") && DISK_RE.test(a.slice(3))) ? [deny("dd of=/dev/...", DISK)] : []),
  mkfs: always("mkfs", DISK, "deny"),
  wipefs: always("wipefs", DISK, "deny"),
  blkdiscard: always("blkdiscard", DISK, "deny"),
  diskutil: (args) => (/^(eraseDisk|eraseVolume|zeroDisk|randomDisk|secureErase|partitionDisk)$/.test(args[0] ?? "") ? [deny(`diskutil ${args[0]}`, DISK)] : []),
  git: gitRule,
  bfg: always("bfg", HISTORY),
  java: (args) => (args.some((a) => /bfg[^/]*\.jar$/i.test(a)) ? [ask("bfg", HISTORY)] : []),
  kubectl: (args) => (args.includes("delete") && !isDryRun(args) ? [ask(`kubectl ${args.slice(0, 4).join(" ")}`, "deletes cluster resources")] : []),
  helm: (args) => (operandsInclude(args, "uninstall", "delete") ? [ask("helm uninstall", "removes a release from the cluster")] : []),
  terraform: iacDestroy("terraform"),
  tofu: iacDestroy("tofu"),
  terragrunt: iacDestroy("terragrunt"),
  pulumi: iacDestroy("pulumi"),
  aws: awsRule,
  gcloud: cliDelete("gcloud"),
  az: cliDelete("az"),
  doctl: cliDelete("doctl"),
  fly: cliDelete("fly"),
  flyctl: cliDelete("flyctl"),
  heroku: (args) => (args.some((a) => /^(apps:destroy|pg:reset)$/.test(a)) ? [ask(`heroku ${args[0]}`, CLOUD)] : []),
  gh: (args) => (["repo", "release"].includes(args[0]) && args[1] === "delete" ? [ask(`gh ${args[0]} delete`, "deletes a GitHub repository or release")] : []),
  docker: dockerRule,
  podman: dockerRule,
  "docker-compose": (args) => dockerRule(["compose", ...args]),
  dropdb: always("dropdb", DB),
  "redis-cli": (args) => (args.some((a) => /^flush(all|db)$/i.test(a)) ? [ask("redis-cli FLUSHALL/FLUSHDB", DB)] : []),
  prisma: (args) => {
    const o = opts(args)
    const [a, b] = o.operands
    const reset = a === "migrate" && b === "reset"
    const lossy = a === "db" && b === "push" && (o.long.has("force-reset") || o.long.has("accept-data-loss"))
    return reset || lossy ? [ask(`prisma ${a} ${b}`, DB)] : []
  },
  rails: (args) => (args.some((a) => /^db:(drop|reset|purge|schema:load)/.test(a)) ? [ask("rails db:drop/reset", DB)] : []),
  rake: (args) => RULES.rails(args),
  "manage.py": (args) => (["flush", "reset_db"].includes(args[0]) ? [ask(`manage.py ${args[0]}`, DB)] : []),
  supabase: (args) => (args[0] === "db" && args[1] === "reset" ? [ask("supabase db reset", DB)] : []),
  alembic: (args) => (args.includes("downgrade") && args.includes("base") ? [ask("alembic downgrade base", DB)] : []),
}

// SQL text is only judged when a pipeline runs it: a SQL client, or inline interpreter code.
const SQL_CLIENTS = new Set(["psql", "mysql", "mariadb", "sqlite3", "pgcli", "mycli", "litecli", "usql", "sqlcmd", "clickhouse", "clickhouse-client", "duckdb", "snowsql", "cockroach", "mongosh", "mongo", "cqlsh", "bq", "wrangler", "turso"])
const INTERPRETERS = new Set(["node", "deno", "bun", "python", "python3", "ruby", "perl", "php"])
const INLINE_CODE = new Set(["-e", "--eval", "-c", "-p", "--print", "-r", "eval"])
const SQL_CHECKS = [
  { re: /\bdrop\s+(table|database|schema)\b/i, what: (m) => `DROP ${m[1].toUpperCase()}`, why: "drops data irreversibly" },
  { re: /\btruncate\s+(table\s+)?[`"\w.]+/i, what: () => "TRUNCATE", why: "deletes every row in a table" },
  { re: /\bdelete\s+from\s+[`"\w.]+/i, unless: /\bwhere\b/i, what: () => "DELETE FROM without WHERE", why: "deletes every row in a table" },
  { re: /\bdropDatabase\s*\(/, what: () => "dropDatabase()", why: "drops data irreversibly" },
]

const runsSql = ([name, ...args]) => SQL_CLIENTS.has(name) || (INTERPRETERS.has(name) && args.some((a) => INLINE_CODE.has(a)))

function sqlFindings(pipeline) {
  if (!pipeline.some((c) => runsSql(unwrap(c.words).words))) return []
  const text = pipeline.flatMap((c) => [...c.words, ...c.docs]).join(" ")
  return text.split(";").flatMap((stmt) => SQL_CHECKS.flatMap((check) => {
    const m = stmt.match(check.re)
    return m && !(check.unless && check.unless.test(stmt)) ? [ask(check.what(m), check.why)] : []
  }))
}

function redirectFindings(redirects) {
  return redirects.filter((r) => /^(>|&>|<>)/.test(r.op) && DISK_RE.test(r.target)).map((r) => deny(`> ${r.target}`, DISK))
}

// ---------------------------------------------------------------------------------------
// Analyzer
// ---------------------------------------------------------------------------------------

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "mksh", "ash", "fish"])

// The script passed to bash/sh/zsh -c, or null.
function shellScript(args) {
  let wantsC = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (/^[-+][oO]$/.test(a)) { i++; continue }
    if (/^-[A-Za-z]+$/.test(a)) { wantsC ||= a.includes("c"); continue }
    if (a.startsWith("-") || a.startsWith("+")) continue
    return wantsC ? a : null
  }
  return null
}

function mktempVars(commands) {
  const names = commands.flatMap((c) => c.words).map((w) => /^([A-Za-z_]\w*)=.*\bmktemp\b/.exec(w)?.[1])
  return names.filter(Boolean)
}

function cwdFor(st, scope) {
  for (let k = scope.length; k >= 0; k--) {
    const key = scope.slice(0, k).join("/")
    if (st.cwds.has(key)) return st.cwds.get(key)
  }
  return st.cwd
}

function changeDir(st, cmd, args, cs) {
  const target = args.find((a) => !a.startsWith("-") || a === "-")
  let next = null
  if (target === undefined || target === "~") next = st.home
  else if (target !== "-") {
    const p = expand(target, cs).path
    next = p ? normalize(p) : null
  }
  st.cwds.set(cmd.scope.join("/"), next)
}

function analyzeCommand(cmd, st, level) {
  const out = redirectFindings(cmd.redirects)
  const { words, viaXargs } = unwrap(cmd.words)
  if (!words.length) return out
  const [name, ...args] = words
  const cs = { ...st, cwd: cwdFor(st, cmd.scope), viaXargs }
  if (SHELLS.has(name)) {
    const script = shellScript(args)
    return script === null ? out : out.concat(analyzeScript(script, cs, level + 1))
  }
  if (name === "eval") return out.concat(analyzeScript(args.join(" "), cs, level + 1))
  if (name === "cd" || name === "pushd") { changeDir(st, cmd, args, cs); return out }
  const rule = RULES[name] ?? (/^(mkfs|mke2fs|newfs)/.test(name) ? RULES.mkfs : null)
  return rule ? out.concat(rule(args, cs)) : out
}

function analyzeScript(src, st, level) {
  if (level > MAX_NESTING) return []
  const { commands, subs } = parse(src)
  const scope = { ...st, tmpVars: new Set([...st.tmpVars, ...mktempVars(commands)]), cwds: new Map([["", st.cwd]]) }
  const findings = subs.flatMap((s) => analyzeScript(s, scope, level + 1))
  const pipelines = new Map()
  for (const c of commands) pipelines.set(c.pipe, [...(pipelines.get(c.pipe) ?? []), c])
  for (const p of pipelines.values()) findings.push(...sqlFindings(p))
  for (const c of commands) findings.push(...analyzeCommand(c, scope, level))
  return findings
}

// ---------------------------------------------------------------------------------------
// Project patterns (additive only) and the public entry point
// ---------------------------------------------------------------------------------------

// One JavaScript regex per line; "#" comments; an optional "deny:" or "ask:" prefix
// (default ask). Invalid lines are skipped: a typo must never break the hook.
export function parsePatterns(text) {
  return text.split(/\r?\n/).flatMap((line) => {
    const s = line.trim()
    if (!s || s.startsWith("#")) return []
    const m = /^(deny|ask):\s*(.+)$/.exec(s)
    try { return [{ level: m ? m[1] : "ask", re: new RegExp(m ? m[2] : s) }] } catch { return [] }
  })
}

function loadPatterns(cwd) {
  const files = new Set([
    path.join(os.homedir(), ".claude", PATTERN_FILE),
    path.join(process.env.CLAUDE_PROJECT_DIR || cwd, ".claude", PATTERN_FILE),
  ])
  return [...files].flatMap((f) => { try { return parsePatterns(fs.readFileSync(f, "utf8")) } catch { return [] } })
}

const patternFindings = (command, patterns) =>
  patterns.filter((p) => p.re.test(command)).map((p) => ({ level: p.level, what: `project rule /${p.re.source}/`, why: `listed in ${PATTERN_FILE}` }))

function dedupe(findings) {
  const seen = new Set()
  return findings.filter((f) => { const k = `${f.level}|${f.what}`; return !seen.has(k) && seen.add(k) })
}

const stripSlash = (p) => (p ? normalize(p) : null)

// ctx: { cwd, home, tmpdir, branch(), defaultBranch(), patterns, mode } - all optional.
export function evaluate(command, ctx = {}) {
  const st = {
    cwd: stripSlash(ctx.cwd ?? process.cwd()),
    home: stripSlash(ctx.home ?? os.homedir()),
    tmpdir: stripSlash(ctx.tmpdir ?? process.env.TMPDIR ?? null),
    tmpVars: new Set(),
    branch: ctx.branch ?? (() => null),
    defaultBranch: ctx.defaultBranch ?? (() => null),
  }
  const findings = dedupe([...analyzeScript(command, st, 0), ...patternFindings(command, ctx.patterns ?? [])])
  if (!findings.length) return null
  const mode = ctx.mode ?? MODE
  const level = mode === "deny" ? "deny" : mode === "ask" ? "ask" : findings.some((f) => f.level === "deny") ? "deny" : "ask"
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

function lazyGit(cwd, args, map = (s) => s) {
  let cached
  return () => {
    if (cached !== undefined) return cached
    try {
      cached = map(execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "ignore"], timeout: 2000 }).toString().trim()) || null
    } catch { cached = null }
    return cached
  }
}

function makeContext(cwd) {
  const dir = cwd || process.cwd()
  return {
    cwd: dir,
    branch: lazyGit(dir, ["rev-parse", "--abbrev-ref", "HEAD"]),
    // Local lookup only (no network): refs/remotes/origin/HEAD -> "origin/main" -> "main".
    defaultBranch: lazyGit(dir, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"], (s) => s.replace(/^[^/]+\//, "")),
    patterns: loadPatterns(dir),
  }
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv[0] === "-h" || argv[0] === "--help") {
    console.log(`superskill guard - PreToolUse hook for Bash. Reads hook JSON on stdin.\n  node guard.mjs --test "<command>"   show the decision for a command\n  SUPERSKILL_GUARD=tiered|ask|deny|off   (default tiered)\n  extra rules: .claude/${PATTERN_FILE} or ~/.claude/${PATTERN_FILE}\nSee hooks/README.md.`)
    return
  }
  if (MODE === "off") return
  if (argv[0] === "--test") {
    const r = evaluate(argv.slice(1).join(" "), makeContext(process.cwd()))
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
  const r = evaluate(command, makeContext(input.cwd))
  if (r) process.stdout.write(decisionJson(r) + "\n")
}

const invokedDirectly = (() => {
  try { return fs.realpathSync(process.argv[1] ?? "") === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false }
})()

if (invokedDirectly) main().catch(() => { /* fail open: a broken guard must not break the session */ })
