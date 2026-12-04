// Hermetic child environment for `claude -p` runs. Zero dependencies, Node >= 20.
//
// The operator's shell is contaminated: ~/.claude holds user skills, plugins, CLAUDE.md, MCP
// servers and settings, and CLAUDE_* / CLAUDECODE variables leak session context into children.
// Modelled on gstack's test/helpers/hermetic-env.ts: an allowlist scrub of the environment plus a
// fresh HOME and CLAUDE_CONFIG_DIR per run. The only thing copied in is the auth credential.
//
//   operator env --allowlist--> PATH, LANG, proxies, CA bundles, ANTHROPIC_API_KEY/BASE_URL/AUTH_TOKEN
//   everything else (CLAUDE_*, CLAUDECODE, MCP_*, GH_TOKEN, ...) is dropped
//   + HOME=<root>/home  CLAUDE_CONFIG_DIR=<root>/home/.claude  DISABLE_AUTOUPDATER=1
//
// Auth: ANTHROPIC_API_KEY (CI) is passed through by name. Locally, an OAuth login lives in
// <config dir>/.credentials.json; copyCredentials() copies that one file and nothing else.

import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const ALLOW_EXACT = new Set([
  "PATH", "TMPDIR", "TERM", "LANG", "LC_ALL", "SHELL", "USER", "LOGNAME", "TZ",
  "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy",
  "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "REQUESTS_CA_BUNDLE",
  "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN",
])

/** Pure scrub: keep allowlisted names, then apply overrides last. */
export function scrubEnv(base, overrides = {}) {
  const out = {}
  for (const [k, v] of Object.entries(base)) if (ALLOW_EXACT.has(k) && v !== undefined) out[k] = v
  for (const [k, v] of Object.entries(overrides)) if (v === undefined) delete out[k]; else out[k] = v
  return out
}

/** Where the operator's own Claude config lives (for copying credentials only). */
export function operatorConfigDir(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || path.join(env.HOME || os.homedir(), ".claude")
}

/**
 * Create <root>/home/.claude with only the credential file. Returns { env, home, configDir, auth }.
 * `auth` is "api-key", "oauth-file" or "none" (the run will fail to authenticate).
 */
export function makeHermetic(root, { base = process.env, extraEnv = {} } = {}) {
  const home = path.join(root, "home")
  const configDir = path.join(home, ".claude")
  fs.mkdirSync(configDir, { recursive: true })
  let auth = base.ANTHROPIC_API_KEY ? "api-key" : "none"
  const cred = path.join(operatorConfigDir(base), ".credentials.json")
  if (auth === "none" && fs.existsSync(cred)) {
    fs.copyFileSync(cred, path.join(configDir, ".credentials.json"))
    fs.chmodSync(path.join(configDir, ".credentials.json"), 0o600)
    auth = "oauth-file"
  }
  const env = scrubEnv(base, {
    HOME: home,
    CLAUDE_CONFIG_DIR: configDir,
    DISABLE_AUTOUPDATER: "1",
    TERM: "dumb",
    LANG: base.LANG || "C.UTF-8",
    ...extraEnv,
  })
  return { env, home, configDir, auth }
}

/** Masking check for a no-skills arm: the hermetic home must hold no skills, plugins or CLAUDE.md. */
export function assertMasked(home) {
  const bad = [
    path.join(home, ".claude", "skills"),
    path.join(home, ".claude", "plugins"),
    path.join(home, ".claude", "CLAUDE.md"),
    path.join(home, ".agents"),
    path.join(home, ".codex"),
  ].filter((p) => fs.existsSync(p))
  if (bad.length) throw new Error(`hermetic home is not masked: ${bad.join(", ")}`)
}

/** Default scratch root, outside any repository so no parent CLAUDE.md / AGENTS.md is discovered. */
export function scratchRoot(name) {
  return path.join(process.env.SUPERSKILL_EVAL_TMP || os.tmpdir(), "superskill-evals", name)
}
