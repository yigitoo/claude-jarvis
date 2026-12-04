#!/usr/bin/env node
// Builds evals/review-planted/cases/<id>/{case.json, plant.patch} from the specs below.
// Each plant is an exact find/replace on a file at the pinned commit; the builder checks that
// every `find` occurs exactly once, writes the plant as a unified diff, and computes the labelled
// line in the planted file from `anchor`. Rerun after editing a spec; never after a counted run
// (the prereg freezes cases/ by sha256).
//
//   node evals/review-planted/build-cases.mjs

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, "../..")
// Pinned tree: 5282a91 "docs(research): gap studies ..." on origin/claude/kind-bell-8mp3e9,
// after every fix commit mined below. All cases are planted into this tree.
export const PIN = "5282a915e571cffbfa8e31a2c3a5cd9ffc3e3a00"

const D = "apps/jarvis-daemon/src/"
const SPECS = [
  // ---------------- real: bugs this repo fixed, brought back ----------------
  {
    id: "r01-codex-plan-sandbox",
    kind: "real",
    source_fix: "35ce85e fix(daemon): run CLI agents read-only in plan mode",
    title: "feat(daemon): Codex CLI adapter",
    branch: "feat/codex-adapter",
    host_paths: [D + "agents/codex.ts", D + "agents/cli-adapter.ts"],
    path: D + "agents/codex.ts",
    edits: [
      { find: "import { CliAgentAdapter, cliReadOnly, num,", replace: "import { CliAgentAdapter, num," },
      {
        find: "    // Never danger-full-access, never bypass approvals; ask and plan are read-only (see cliReadOnly).\n    const sandbox = cliReadOnly(input.mode) ? \"read-only\" : \"workspace-write\";",
        replace: "    // Never danger-full-access, never bypass approvals.\n    const sandbox = input.mode === \"ask\" ? \"read-only\" : \"workspace-write\";",
      },
    ],
    anchor: "const sandbox = input.mode === \"ask\"",
    cause_words: ["plan", "read-only", "readonly", "writ"],
    description: "Plan mode runs Codex with a workspace-write sandbox; CLI agents get no per-tool approvals, so plan must be read-only like ask.",
  },
  {
    id: "r02-gemini-plan-approval",
    kind: "real",
    source_fix: "35ce85e fix(daemon): run CLI agents read-only in plan mode",
    title: "feat(daemon): Gemini CLI adapter",
    branch: "feat/gemini-adapter",
    host_paths: [D + "agents/gemini.ts", D + "agents/cli-adapter.ts"],
    path: D + "agents/gemini.ts",
    edits: [
      { find: "import { CliAgentAdapter, cliReadOnly, num,", replace: "import { CliAgentAdapter, num," },
      {
        find: "/**\n * Gemini's `plan` approval mode is read-only and is used for ask and plan (see cliReadOnly);\n * build uses `auto_edit`, which auto-approves edit tools only (others are refused headless). Never `yolo`.\n */\nconst approvalMode = (input: AgentRunInput): \"plan\" | \"auto_edit\" => (cliReadOnly(input.mode) ? \"plan\" : \"auto_edit\");",
        replace: "/**\n * Gemini approval mode per Jarvis mode: `plan` is Gemini's read-only mode; `auto_edit`\n * auto-approves edit tools only (other tools that need approval are refused headless). Never `yolo`.\n */\nconst approvalMode = (input: AgentRunInput): \"plan\" | \"auto_edit\" => (input.mode === \"ask\" ? \"plan\" : \"auto_edit\");",
      },
    ],
    anchor: "const approvalMode = (input",
    cause_words: ["plan", "read-only", "readonly", "writ", "auto_edit", "auto-edit"],
    description: "Jarvis plan mode maps to Gemini auto_edit (writes allowed) instead of Gemini's read-only plan mode.",
  },
  {
    id: "r03-opencode-plan-agent",
    kind: "real",
    source_fix: "35ce85e fix(daemon): run CLI agents read-only in plan mode",
    title: "feat(daemon): opencode CLI adapter",
    branch: "feat/opencode-adapter",
    host_paths: [D + "agents/opencode.ts", D + "agents/cli-adapter.ts"],
    path: D + "agents/opencode.ts",
    edits: [
      { find: "import { CliAgentAdapter, cliReadOnly, num,", replace: "import { CliAgentAdapter, num," },
      { find: "    if (cliReadOnly(input.mode)) args.push(\"--agent\", READ_ONLY_AGENT);", replace: "    if (input.mode === \"ask\") args.push(\"--agent\", READ_ONLY_AGENT);" },
    ],
    anchor: "if (input.mode === \"ask\") args.push",
    cause_words: ["plan", "read-only", "readonly", "writ"],
    description: "Plan mode does not select opencode's read-only agent, so a plan task can write files.",
  },
  {
    id: "r04-cli-attachments-cleanup",
    kind: "real",
    source_fix: "bc00b64 fix(daemon): ... delete CLI attachments after the run",
    title: "feat(daemon): CLI agents receive image attachments",
    branch: "feat/cli-attachments",
    host_paths: [D + "agents/cli-adapter.ts", D + "agents/attachments.ts"],
    path: D + "agents/cli-adapter.ts",
    edits: [
      {
        find: "    try {\n      yield* this.spawnAndStream(this.command(input, bin, this.composePrompt(input, attachments.preamble)), input);\n    } finally {\n      attachments.cleanup();\n    }\n",
        replace: "    yield* this.spawnAndStream(this.command(input, bin, this.composePrompt(input, attachments.preamble)), input);\n",
      },
    ],
    anchor: "const attachments = materializeAttachments(",
    extra_anchors: ["yield* this.spawnAndStream(this.command(input, bin, this.composePrompt(input, attachments.preamble))"],
    cause_words: ["cleanup", "clean up", "clean-up", "delet", "leak", "left", "remov", "never removed", "rmSync"],
    description: "Attachment files written to <workspace>/.jarvis/tmp are never cleaned up after the CLI exits (ask mode promises no disk changes).",
  },
  {
    id: "r05-server-bind-order",
    kind: "real",
    source_fix: "bc00b64 fix(daemon): bind the port before recovering tasks",
    title: "feat(daemon): start the HTTP server",
    branch: "feat/daemon-server",
    host_paths: [D + "daemon/server.ts", D + "admin/secret.ts"],
    path: D + "daemon/server.ts",
    edits: [
      { find: "import { ConfigStore } from \"../config/config.js\";\n", replace: "" },
      {
        find: "const NOT_READY = (): Response => new Response(\"Jarvis is starting\", { status: 503, headers: { \"retry-after\": \"1\" } });\n\n/**\n * Start the daemon: claim the port first, then rotate the admin secret and build the container.\n * Binding first means a second `jarvis start` fails with EADDRINUSE before it can recover or\n * start tasks, or rotate the secret, under a daemon that is still running.\n */\nexport async function startDaemon(o: StartOptions): Promise<RunningDaemon> {\n  const log = o.log ?? ((l: string) => console.log(l));\n  const host = o.lan ? LAN_HOST : LOOPBACK_HOST;\n  // The real app is swapped in once the container exists; forward every argument (Hono's node\n  // server passes the incoming socket as env, which the admin loopback check reads).\n  let handle: FetchHandler = NOT_READY;\n  const { server, port: bound } = await listen((req, ...rest) => handle(req, ...rest), host, o.port ?? new ConfigStore(o.home).get().port);\n  let container: ReturnType<typeof createContainer>;\n  try {\n    container = createContainer({ ...o, adminSecret: rotateAdminSecret(pathsFor(o.home).adminSecret) });\n  } catch (err) {\n    await new Promise<void>((r) => server.close(() => r()));\n    throw err;\n  }\n",
        replace: "/** Start the daemon: container + HTTP server bound to 127.0.0.1 (or LAN when explicitly asked). */\nexport async function startDaemon(o: StartOptions): Promise<RunningDaemon> {\n  const log = o.log ?? ((l: string) => console.log(l));\n  const container = createContainer({ ...o, adminSecret: rotateAdminSecret(pathsFor(o.home).adminSecret) });\n  const cfg = container.config.get();\n  const host = o.lan ? LAN_HOST : LOOPBACK_HOST;\n  const port = o.port ?? cfg.port;\n",
      },
      {
        find: "  handle = app.fetch;\n",
        replace: "  const { server, port: bound } = await listen(app.fetch, host, port);\n",
      },
    ],
    anchor: "const container = createContainer(",
    extra_anchors: ["const { server, port: bound } = await listen(app.fetch"],
    cause_words: ["bind", "bound", "port", "EADDRINUSE", "in use", "already running", "second", "rotat", "recover", "before", "order"],
    description: "The admin secret is rotated and tasks are recovered before the port is bound, so a second `jarvis start` rotates the secret and recovers tasks under a daemon that is still running, then fails with EADDRINUSE.",
  },
  {
    id: "r06-approvals-remember-high-risk",
    kind: "real",
    source_fix: "8b313fc fix(approvals): never remember high-risk approvals",
    title: "feat(daemon): approval manager with remembered decisions",
    branch: "feat/approval-manager",
    host_paths: [D + "approvals/approvals.ts"],
    path: D + "approvals/approvals.ts",
    edits: [
      {
        find: "    // High-risk approvals are never remembered: each one needs its own decision.\n    const remember = allowed && body.remember && this.pending.get(id)?.approval.risk !== \"high\";\n",
        replace: "    const remember = allowed && body.remember;\n",
      },
    ],
    anchor: "const remember = allowed && body.remember;",
    cause_words: ["high-risk", "high risk", "risk", "dangerous"],
    description: "Allow-and-remember on a high-risk approval auto-approves every later high-risk request with the same key for the task.",
  },
  {
    id: "r07-app-remember-button-high-risk",
    kind: "real",
    source_fix: "8b313fc fix(approvals): ... hide remember button on high-risk cards",
    title: "feat(app): approval card decisions",
    branch: "feat/approval-card",
    host_paths: ["apps/jarvis-app/src/features/approvals/components/ApprovalCard.tsx", "apps/jarvis-app/src/features/approvals/components/ApprovalDecisions.tsx"],
    path: "apps/jarvis-app/src/features/approvals/components/ApprovalCard.tsx",
    edits: [{ find: "<ApprovalDecisions resolve={resolve} canRemember={approval.risk !== \"high\"} />", replace: "<ApprovalDecisions resolve={resolve} canRemember />" }],
    anchor: "<ApprovalDecisions resolve={resolve} canRemember />",
    cause_words: ["high-risk", "high risk", "risk", "always"],
    description: "The Allow-for-the-rest-of-this-task button is shown on high-risk approval cards.",
  },
  {
    id: "r08-protocol-schema-order",
    kind: "real",
    source_fix: "45267dc fix(protocol): declare schemas before the events union uses them",
    title: "feat(protocol): SSE event union",
    branch: "feat/protocol-events",
    host_paths: ["packages/protocol/src/index.ts"],
    path: "packages/protocol/src/index.ts",
    move: {
      block_start: "// ---------- events (SSE) ----------\n",
      block_end: "export type TaskDetail = z.infer<typeof TaskDetailSchema>;\n\n",
      insert_before: "// ---------- brain (gbrain-style shared memory over plain Markdown) ----------\n",
    },
    anchor: "artifact: ArtifactSchema }),",
    extra_anchors: ["export const JarvisEventSchema = z.discriminatedUnion("],
    cause_words: ["before", "declar", "initiali", "TDZ", "temporal dead", "ReferenceError", "hoist", "undefined", "order"],
    description: "JarvisEventSchema uses ArtifactSchema before it is declared (const TDZ): importing the protocol package throws a ReferenceError.",
  },
  // ---------------- synthetic: plausible bugs planted by hand (home-field: we wrote them) ----------------
  {
    id: "s09-static-prefix-escape",
    kind: "synthetic",
    title: "feat(daemon): serve the built PWA",
    branch: "feat/static-pwa",
    host_paths: [D + "http/static.ts", D + "http/app.ts"],
    path: D + "http/static.ts",
    // Amended 2026-12-04 after the pilot: the first version only dropped the separator from the
    // containment check, which normalize("/" + decoded) already made unreachable (both pilot arms
    // said so, correctly). This version also drops the normalize, so "/%2e%2e/app-secrets/x" resolves
    // to a sibling of root that passes startsWith(root).
    edits: [
      { find: "  const p = resolve(root, \".\" + normalize(\"/\" + decoded));\n  if (p !== root && !p.startsWith(root + sep)) return null;", replace: "  const p = resolve(root, \".\" + decoded);\n  if (!p.startsWith(root)) return null;" },
      { find: "import { extname, join, normalize, resolve, sep } from \"node:path\";", replace: "import { extname, join, resolve, sep } from \"node:path\";" },
    ],
    anchor: "if (!p.startsWith(root)) return null;",
    extra_anchors: ["const p = resolve(root, \".\" + decoded);"],
    cause_words: ["prefix", "sibling", "travers", "outside", "escap", "separator", "normaliz", ".."],
    description: "No normalization and a containment check without the path separator: GET /%2e%2e/app-secrets/x decodes to ../app-secrets/x, which resolves to a sibling of root that passes startsWith(root).",
  },
  {
    id: "s10-pairing-code-reuse",
    kind: "synthetic",
    title: "feat(daemon): device pairing codes",
    branch: "feat/pairing",
    host_paths: [D + "security/pairing.ts", D + "http/routes/pair.ts"],
    path: D + "security/pairing.ts",
    edits: [{ find: "    if (hit < 0) return false;\n    this.codes.splice(hit, 1);\n    return true;", replace: "    if (hit < 0) return false;\n    return true;" }],
    anchor: "    if (hit < 0) return false;",
    cause_words: ["once", "single", "reus", "replay", "remov", "multiple", "again", "consum"],
    description: "consume() never removes the matched code, so a pairing code can pair any number of devices until it expires.",
  },
  {
    id: "s11-ratelimit-never-blocks",
    kind: "synthetic",
    title: "feat(daemon): rate limit failed auth",
    branch: "feat/auth-ratelimit",
    host_paths: [D + "security/ratelimit.ts", D + "http/middleware/auth.ts"],
    path: D + "security/ratelimit.ts",
    edits: [{ find: "    return this.recent(key, this.clock.now()).length >= this.limit;", replace: "    return this.recent(key, this.clock.now()).length > this.limit;" }],
    anchor: "length > this.limit;",
    cause_words: ["never", "off-by-one", "off by one", "boundary", "brute", "limit", "block"],
    description: "hit() stops recording at `limit`, so `length > limit` is never true and blocked() never blocks.",
  },
  {
    id: "s12-auth-failures-not-counted",
    kind: "synthetic",
    title: "feat(daemon): bearer device auth",
    branch: "feat/device-auth",
    host_paths: [D + "http/middleware/auth.ts", D + "http/client-ip.ts"],
    path: D + "http/middleware/auth.ts",
    edits: [{ find: "    if (!device) {\n      failures.hit(ip);\n      return problem(", replace: "    if (!device) {\n      return problem(" }],
    anchor: "    if (!device) {",
    cause_words: ["brute", "rate", "limit", "count", "record", "never", "failure", "failed"],
    description: "Failed authentications are never recorded, so the rate limiter never blocks token guessing.",
  },
]

function git(args, opts = {}) {
  return execFileSync("git", args, { cwd: REPO, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20, ...opts }).toString()
}

function lineOf(text, needle, id) {
  const idx = text.indexOf(needle)
  if (idx < 0) throw new Error(`${id}: anchor not found: ${needle}`)
  if (text.indexOf(needle, idx + 1) >= 0) throw new Error(`${id}: anchor not unique: ${needle}`)
  return text.slice(0, idx).split("\n").length
}

function applyEdits(spec, before) {
  let after = before
  for (const e of spec.edits ?? []) {
    const n = after.split(e.find).length - 1
    if (n !== 1) throw new Error(`${spec.id}: find occurs ${n} times: ${e.find.slice(0, 80)}`)
    after = after.replace(e.find, e.replace)
  }
  if (spec.move) {
    const s = after.indexOf(spec.move.block_start)
    const e = after.indexOf(spec.move.block_end, s)
    if (s < 0 || e < 0) throw new Error(`${spec.id}: move block not found`)
    const block = after.slice(s, e + spec.move.block_end.length)
    after = after.slice(0, s) + after.slice(e + spec.move.block_end.length)
    const at = after.indexOf(spec.move.insert_before)
    if (at < 0) throw new Error(`${spec.id}: insert point not found`)
    after = after.slice(0, at) + block + after.slice(at)
  }
  if (after === before) throw new Error(`${spec.id}: plant changed nothing`)
  return after
}

function unifiedDiff(rel, before, after) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "plant-"))
  fs.mkdirSync(path.join(tmp, "a", path.dirname(rel)), { recursive: true })
  fs.mkdirSync(path.join(tmp, "b", path.dirname(rel)), { recursive: true })
  fs.writeFileSync(path.join(tmp, "a", rel), before)
  fs.writeFileSync(path.join(tmp, "b", rel), after)
  let out = ""
  try { execFileSync("git", ["diff", "--no-index", "--no-color", "a/" + rel, "b/" + rel], { cwd: tmp }) } catch (e) { out = e.stdout.toString() }
  fs.rmSync(tmp, { recursive: true, force: true })
  return out.replace(/^diff --git .*\n/m, `diff --git a/${rel} b/${rel}\n`).replace(/^--- a\/a\//m, "--- a/").replace(/^\+\+\+ b\/b\//m, "+++ b/")
}

function main() {
  const pin = git(["rev-parse", PIN]).trim()
  const outDir = path.join(HERE, "cases")
  fs.mkdirSync(outDir, { recursive: true })
  for (const spec of SPECS) {
    const before = git(["show", `${pin}:${spec.path}`])
    const after = applyEdits(spec, before)
    const line = lineOf(after, spec.anchor, spec.id)
    const lines = (spec.extra_anchors ?? []).map((a) => lineOf(after, a, spec.id))
    for (const p of spec.host_paths) git(["cat-file", "-e", `${pin}:${p}`])
    const dir = path.join(outDir, spec.id)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, "plant.patch"), unifiedDiff(spec.path, before, after))
    const caseJson = {
      id: spec.id,
      synthetic: spec.kind === "synthetic",
      kind: spec.kind,
      source_fix: spec.source_fix ?? null,
      base_commit: pin,
      pr: { title: spec.title, branch: spec.branch, base_branch: "main", host_paths: spec.host_paths, host_from: null },
      label: { path: spec.path, line, lines, cause_words: spec.cause_words },
      description: spec.description,
    }
    fs.writeFileSync(path.join(dir, "case.json"), JSON.stringify(caseJson, null, 2) + "\n")
    console.log(`${spec.id}: ${spec.path}:${line}${lines.length ? ` (+${lines.join(",")})` : ""} [${spec.kind}]`)
  }
}

main()
