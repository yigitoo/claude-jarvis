import { isAbsolute, relative, resolve, basename } from "node:path";
import { homedir } from "node:os";
import type { TaskMode } from "@superskill/protocol";
import { oneLine, sha256Hex } from "./util.js";
import { redactString } from "./redact.js";

export type Risk = "low" | "medium" | "high";

export interface Classification {
  risk: Risk;
  /** Why the guard flagged it (shown on the phone). */
  reason?: string;
  /** One human line, e.g. "Run: npm test". Already redacted. */
  summary: string;
  /** medium calls that may be auto-approved when config.autoApproveMedium is on. */
  autoApprovable: boolean;
  /** Key used by "remember" (same tool + pattern for the rest of the task). */
  rememberKey: string;
}

export type PolicyDecision = { action: "deny"; reason: string } | { action: "classify" };

const READ_ONLY_TOOLS = new Set([
  "Read", "Grep", "Glob", "LS", "NotebookRead", "WebSearch", "WebFetch", "TodoWrite", "TodoRead",
  "Skill", "ToolSearch", "ListMcpResourcesTool", "ReadMcpResourceTool", "BashOutput", "ExitPlanMode",
]);
/** Tools that spawn sub-work whose own tool calls are checked individually. */
const DELEGATING_TOOLS = new Set(["Task", "Agent"]);
const FILE_WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
export const ASK_MODE_TOOLS = ["Read", "Grep", "Glob", "WebSearch", "WebFetch", "Skill", "TodoWrite"];

const SECRET_FILE_RE =
  /(^|[\\/])(\.env(\.[^\\/]*)?|\.envrc|\.npmrc|\.pypirc|\.netrc|\.pgpass|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|[^\\/]*\.(pem|key|p12|pfx|keystore|jks)|credentials(\.json)?|secrets?(\.[a-z]+)?|\.git-credentials|service-account[^\\/]*\.json|\.aws[\\/][^\\/]*|\.ssh[\\/][^\\/]*|\.gnupg[\\/][^\\/]*|\.docker[\\/]config\.json|\.kube[\\/]config)$/i;
/** Paths whose modification changes what is allowed to run (privilege escalation). */
const CONTROL_FILE_RE = /(^|[\\/])(\.git[\\/](hooks|config)|\.claude[\\/]settings[^\\/]*\.json|\.husky[\\/]|\.github[\\/]workflows[\\/])/i;

export function isSecretPath(p: string): boolean {
  if (/\.env\.(example|sample|template)$/i.test(p)) return false;
  return SECRET_FILE_RE.test(p);
}

export function isInside(root: string, p: string): boolean {
  const abs = resolve(root, p);
  const rel = relative(resolve(root), abs);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function filePathOf(input: Record<string, unknown>): string | null {
  for (const k of ["file_path", "path", "notebook_path"]) {
    const v = input[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

function displayPath(ws: string, p: string): string {
  const abs = resolve(ws, p);
  return isInside(ws, abs) ? relative(ws, abs) || "." : abs;
}

// ---------- Bash ----------

interface Rule {
  re: RegExp;
  reason: string;
}

/** High-risk shell patterns. Conservative on purpose. */
const HIGH_RULES: Rule[] = [
  { re: /\brm\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\b|--recursive|--force)/, reason: "Recursive or forced delete (rm -r/-f)" },
  { re: /\bfind\b[^|;&]*\s-(delete|exec|execdir|ok)\b/, reason: "find with -delete/-exec" },
  { re: /\bgit\s+push\b/, reason: "git push sends code off this computer" },
  { re: /\bgit\s+reset\s+[^|;&]*--hard\b/, reason: "git reset --hard discards work" },
  { re: /\bgit\s+clean\s+[^|;&]*-[a-zA-Z]*[fdx]/, reason: "git clean deletes untracked files" },
  { re: /\bgit\s+(checkout|restore)\s+[^|;&]*(\s--\s|\s\.(\s|$))/, reason: "git checkout/restore discards local changes" },
  { re: /\bgit\s+branch\s+[^|;&]*-D\b/, reason: "Force-deletes a branch" },
  { re: /\bgit\s+(rebase|filter-branch|filter-repo|update-ref|reflog\s+expire|gc\s+--prune)/, reason: "Rewrites git history" },
  { re: /\bgit\s+stash\s+(drop|clear)\b/, reason: "Drops stashed work" },
  { re: /\b(drop\s+(table|database|schema|index|view)|truncate\s+table)\b/i, reason: "Destructive SQL (DROP/TRUNCATE)" },
  { re: /\bdelete\s+from\s+\w+(?![^;]*\bwhere\b)/i, reason: "DELETE without WHERE" },
  { re: /\b(curl|wget|fetch)\b[^|]*\|\s*(sudo\s+)?(ba|z|k|da|fi)?sh\b/, reason: "Pipes a download into a shell" },
  { re: /\b(base64|xxd)\b[^|]*\|\s*(ba|z)?sh\b/, reason: "Decodes and executes a payload" },
  { re: /\b(curl|wget|nc|ncat|netcat|ssh|scp|sftp|rsync|ftp|telnet|socat)\b/, reason: "Network egress command" },
  { re: /\b(npm|pnpm|yarn|bun)\s+(publish|unpublish|deprecate|owner|token|login|adduser)\b/, reason: "Publishes or changes registry auth" },
  { re: /\b(docker|podman)\s+(push|login|rm|rmi|system\s+prune|volume\s+rm)\b/, reason: "Container push/removal" },
  { re: /\b(gh|glab)\s+(release|repo\s+(delete|create|edit)|secret|auth|api)\b/, reason: "Changes remote repository state" },
  { re: /\bsudo\b|\bdoas\b|\bsu\s+-?\w*/, reason: "Privilege escalation" },
  { re: /\bchmod\s+(-R\s+)?[0-7]*7[0-7]{2}\b|\bchmod\s+-R\b|\bchown\s+-R\b/, reason: "Broad permission change" },
  { re: /\b(mkfs|fdisk|diskutil\s+erase|dd\s+if=)|>\s*\/dev\/(sd|disk|nvme)/, reason: "Disk-level operation" },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: "Fork bomb" },
  { re: /\b(shutdown|reboot|halt|poweroff|killall|pkill)\b|\bkill\s+-9\b/, reason: "Kills processes or stops the machine" },
  { re: /\b(crontab|launchctl|systemctl|schtasks)\b/, reason: "Installs persistent jobs/services" },
  { re: /\b(eval|exec)\s/, reason: "eval/exec of dynamic code" },
  { re: /\b(printenv|env)\s*($|[|;&>])|\bset\s*($|\|)|\bexport\s+-p\b/, reason: "Dumps environment (may contain secrets)" },
  { re: /\bsecurity\s+(find-generic-password|find-internet-password|dump-keychain)\b/, reason: "Reads the keychain" },
  { re: /\bhistory\b|\.(bash|zsh)_history\b/, reason: "Reads shell history" },
];

const LOW_COMMANDS = new Set([
  "ls", "pwd", "cat", "head", "tail", "wc", "grep", "rg", "ag", "find", "tree", "file", "stat", "du", "df",
  "echo", "printf", "which", "whereis", "type", "date", "uname", "whoami", "basename", "dirname", "realpath",
  "sort", "uniq", "cut", "tr", "diff", "cmp", "less", "more", "jq", "true", "false", "test", "[",
]);
const LOW_GIT = new Set(["status", "log", "diff", "show", "branch", "remote", "rev-parse", "ls-files", "blame", "describe", "shortlog", "tag"]);
const LOW_VERSION_RE = /^(node|npm|pnpm|yarn|bun|deno|python3?|pip3?|go|cargo|rustc|java|ruby|tsc|git|claude|codex|gemini)\s+(-v|--version|version)$/;
const MEDIUM_AUTO_RE: RegExp[] = [
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(test|tests|build|lint|typecheck|check|format|fmt|lint:fix|format:check|ci)(\s|$)/,
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(test|build|lint|typecheck|check|format)[:\w-]*(\s|$)/,
  /^npx\s+(--no-install\s+)?(vitest|jest|tsc|eslint|prettier|playwright\s+test|biome)(\s|$)/,
  /^(vitest|jest|tsc|eslint|prettier|biome|ruff|black|mypy|pytest|flake8|rubocop|rspec)(\s|$)/,
  /^(python3?\s+-m\s+(pytest|unittest|mypy|ruff|black))(\s|$)/,
  /^(go\s+(test|build|vet|fmt)|gofmt|cargo\s+(test|build|check|clippy|fmt)|make\s+(test|build|lint|check)|mvn\s+(test|verify|package)|gradle\s+(test|build)|\.\/gradlew\s+(test|build))(\s|$)/,
  /^git\s+(add|commit|stash(\s+push)?|switch|checkout\s+-b|mv)(\s|$)/,
  /^(mkdir|touch|cp|mv)\s/,
];

/** Split on && || ; | and newlines (good enough for classification; quotes are not parsed). */
function splitCommands(cmd: string): string[] {
  return cmd
    .split(/&&|\|\||;|\n|\|/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function stripEnvPrefix(c: string): string {
  return c.replace(/^(\s*[A-Za-z_][A-Za-z0-9_]*=("[^"]*"|'[^']*'|\S*)\s+)+/, "").replace(/^(command|time|nice)\s+/, "");
}

function classifySingle(c: string): { risk: Risk; auto: boolean } {
  const s = stripEnvPrefix(c);
  const words = s.split(/\s+/);
  const head = basename(words[0] ?? "");
  if (LOW_VERSION_RE.test(s)) return { risk: "low", auto: true };
  if (head === "git" && LOW_GIT.has(words[1] ?? "") && !/\s-(d|D|m|M)\b|--delete|--set-url|\badd\b|\bremove\b|\brename\b/.test(s)) {
    return { risk: "low", auto: true };
  }
  if (LOW_COMMANDS.has(head) && !/(^|\s)(-i|--in-place)\b/.test(s)) return { risk: "low", auto: true };
  if (head === "sed" && !/\s-i\b|--in-place/.test(s)) return { risk: "low", auto: true };
  for (const re of MEDIUM_AUTO_RE) if (re.test(s)) return { risk: "medium", auto: true };
  // Installs fetch code from the network and may run lifecycle scripts: ask, never auto.
  return { risk: "medium", auto: false };
}

/** Redirection targets: `> file`, `>> file`, `tee file`. */
function writeTargets(cmd: string): string[] {
  const out: string[] = [];
  for (const m of cmd.matchAll(/(?:^|[^0-9&>])>>?\s*("[^"]+"|'[^']+'|[^\s;&|]+)/g)) out.push(m[1]!.replace(/^["']|["']$/g, ""));
  for (const m of cmd.matchAll(/\btee\s+(?:-a\s+)?("[^"]+"|'[^']+'|[^\s;&|]+)/g)) out.push(m[1]!.replace(/^["']|["']$/g, ""));
  return out.filter((t) => !/^\/dev\/(null|stdout|stderr)$/.test(t) && !/^&\d$/.test(t));
}

export function classifyBash(command: string, workspace: string): Omit<Classification, "summary" | "rememberKey"> {
  const cmd = command.trim();
  for (const rule of HIGH_RULES) if (rule.re.test(cmd)) return { risk: "high", reason: rule.reason, autoApprovable: false };
  const tokens = cmd.split(/[\s;&|<>()"'`=]+/).filter(Boolean);
  if (tokens.some((t) => isSecretPath(t))) {
    return { risk: "high", reason: "Touches a secrets file (.env, keys, credentials)", autoApprovable: false };
  }
  for (const t of writeTargets(cmd)) {
    const expanded = t.startsWith("~") ? t.replace(/^~/, homedir()) : t;
    if (!isInside(workspace, expanded)) return { risk: "high", reason: `Writes outside the workspace: ${t}`, autoApprovable: false };
  }
  if (/\$\(|`/.test(cmd)) return { risk: "medium", reason: "Command substitution", autoApprovable: false };
  let risk: Risk = "low";
  let auto = true;
  for (const part of splitCommands(cmd)) {
    const r = classifySingle(part);
    if (r.risk === "medium") risk = "medium";
    auto = auto && r.auto;
  }
  if (writeTargets(cmd).length > 0 && risk === "low") risk = "medium";
  return { risk, autoApprovable: auto, reason: risk === "medium" && !auto ? "Not on the known-safe command list" : undefined };
}

function bashRememberKey(command: string): string {
  const first = splitCommands(stripEnvPrefix(command.trim()))[0] ?? "";
  return `Bash:${first.split(/\s+/).slice(0, 2).join(" ")}`;
}

// ---------- main classifier ----------

export function summarize(tool: string, input: Record<string, unknown>, workspace: string): string {
  const fp = filePathOf(input);
  const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string) : "");
  let s: string;
  switch (tool) {
    case "Bash":
      s = `Run: ${str("command")}`;
      break;
    case "Edit":
    case "MultiEdit":
      s = `Edit ${fp ? displayPath(workspace, fp) : "file"}`;
      break;
    case "Write":
      s = `Write ${fp ? displayPath(workspace, fp) : "file"}`;
      break;
    case "NotebookEdit":
      s = `Edit notebook ${fp ? displayPath(workspace, fp) : ""}`;
      break;
    case "Read":
      s = `Read ${fp ? displayPath(workspace, fp) : "file"}`;
      break;
    case "Grep":
      s = `Search code for "${str("pattern")}"`;
      break;
    case "Glob":
      s = `Find files ${str("pattern")}`;
      break;
    case "WebFetch":
      s = `Fetch ${str("url")}`;
      break;
    case "WebSearch":
      s = `Web search: ${str("query")}`;
      break;
    case "Task":
    case "Agent":
      s = `Delegate: ${str("description") || str("prompt")}`;
      break;
    case "Skill":
      s = `Use skill ${str("skill") || str("command")}`;
      break;
    default:
      s = fp ? `${tool} ${displayPath(workspace, fp)}` : tool;
  }
  return oneLine(redactString(s), 200);
}

export function classify(tool: string, input: Record<string, unknown>, workspace: string): Classification {
  const summary = summarize(tool, input, workspace);
  const fp = filePathOf(input);

  if (tool === "Bash") {
    const command = typeof input.command === "string" ? input.command : "";
    const r = classifyBash(command, workspace);
    const rememberKey = r.risk === "high" ? `Bash#${sha256Hex(command)}` : bashRememberKey(command);
    return { ...r, summary, rememberKey };
  }

  if (FILE_WRITE_TOOLS.has(tool)) {
    if (!fp) return { risk: "high", reason: "Write without a path", summary, autoApprovable: false, rememberKey: `${tool}#nopath` };
    const abs = resolve(workspace, fp);
    if (isSecretPath(abs)) return { risk: "high", reason: "Writes a secrets file", summary, autoApprovable: false, rememberKey: `${tool}#${abs}` };
    if (!isInside(workspace, abs)) return { risk: "high", reason: "Writes outside the workspace", summary, autoApprovable: false, rememberKey: `${tool}#${abs}` };
    if (CONTROL_FILE_RE.test(abs)) return { risk: "high", reason: "Changes git hooks, CI workflows or Claude permissions", summary, autoApprovable: false, rememberKey: `${tool}#${abs}` };
    const dir = relative(workspace, resolve(abs, "..")) || ".";
    return { risk: "medium", summary, autoApprovable: true, rememberKey: `${tool === "MultiEdit" ? "Edit" : tool}:${dir}` };
  }

  if (READ_ONLY_TOOLS.has(tool) || DELEGATING_TOOLS.has(tool)) {
    if (fp && isSecretPath(resolve(workspace, fp))) {
      return { risk: "high", reason: "Reads a secrets file (contents would leave this computer)", summary, autoApprovable: false, rememberKey: `${tool}#${fp}` };
    }
    if (fp && !isInside(workspace, fp) && tool !== "WebFetch") {
      return { risk: "medium", reason: "Reads outside the workspace", summary, autoApprovable: false, rememberKey: `${tool}:outside` };
    }
    return { risk: "low", summary, autoApprovable: true, rememberKey: tool };
  }

  if (tool.startsWith("mcp__")) {
    return { risk: "medium", reason: "MCP tool from your Claude configuration", summary, autoApprovable: false, rememberKey: tool };
  }
  return { risk: "medium", reason: "Unknown tool", summary, autoApprovable: false, rememberKey: tool };
}

/**
 * Mode policy, applied before risk classification.
 *  ask  -> read-only tools only
 *  plan -> may write only under docs/superskill/**, read-only shell
 *  build-> everything goes through classification + approvals
 */
export function modePolicy(mode: TaskMode, tool: string, input: Record<string, unknown>, workspace: string): PolicyDecision {
  if (mode === "build") return { action: "classify" };
  if (mode === "ask") {
    if (ASK_MODE_TOOLS.includes(tool) || tool === "LS" || tool === "ToolSearch") return { action: "classify" };
    return { action: "deny", reason: `Ask mode is read-only; ${tool} is not available. Answer from what you can read.` };
  }
  // plan
  if (FILE_WRITE_TOOLS.has(tool)) {
    const fp = filePathOf(input);
    const allowedRoot = resolve(workspace, "docs", "superskill");
    if (fp && isInside(allowedRoot, resolve(workspace, fp))) return { action: "classify" };
    return { action: "deny", reason: "Plan mode may only write under docs/superskill/. Do not edit code; describe the change in the plan instead." };
  }
  if (tool === "Bash") {
    const command = typeof input.command === "string" ? input.command : "";
    if (classifyBash(command, workspace).risk === "low") return { action: "classify" };
    return { action: "deny", reason: "Plan mode allows only read-only shell commands (ls, cat, git status/log/diff, grep...)." };
  }
  return { action: "classify" };
}

