import { homedir } from "node:os";
import { basename } from "node:path";
import { isInside, isSecretPath } from "./paths.js";
import type { Classification, Risk } from "./types.js";

interface Rule {
  re: RegExp;
  reason: string;
  /** Asked even in Full Access mode (see Classification.critical). */
  critical?: true;
}

/** High-risk shell patterns. Conservative on purpose: a false "ask" is cheap, a false "allow" is not. */
const HIGH_RULES: readonly Rule[] = [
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
  { re: /\b(curl|wget|fetch)\b[^|]*\|\s*(sudo\s+)?(ba|z|k|da|fi)?sh\b/, reason: "Pipes a download into a shell", critical: true },
  { re: /\b(base64|xxd)\b[^|]*\|\s*(ba|z)?sh\b/, reason: "Decodes and executes a payload", critical: true },
  { re: /\b(curl|wget|nc|ncat|netcat|ssh|scp|sftp|rsync|ftp|telnet|socat)\b/, reason: "Network egress command" },
  { re: /\b(npm|pnpm|yarn|bun)\s+(publish|unpublish|deprecate|owner|token|login|adduser)\b/, reason: "Publishes or changes registry auth" },
  { re: /\b(docker|podman)\s+(push|login|rm|rmi|system\s+prune|volume\s+rm)\b/, reason: "Container push/removal" },
  { re: /\b(gh|glab)\s+(release|repo\s+(delete|create|edit)|secret|auth|api)\b/, reason: "Changes remote repository state" },
  { re: /\bsudo\b|\bdoas\b|\bsu\s+-?\w*/, reason: "Privilege escalation", critical: true },
  { re: /\bchmod\s+(-R\s+)?[0-7]*7[0-7]{2}\b|\bchmod\s+-R\b|\bchown\s+-R\b/, reason: "Broad permission change" },
  { re: /\b(mkfs|fdisk|diskutil\s+erase|dd\s+if=)|>\s*\/dev\/(sd|disk|nvme)/, reason: "Disk-level operation", critical: true },
  { re: /:\(\)\s*\{\s*:\|:&\s*\};:/, reason: "Fork bomb" },
  { re: /\b(shutdown|reboot|halt|poweroff|killall|pkill)\b|\bkill\s+-9\b/, reason: "Kills processes or stops the machine" },
  { re: /\b(crontab|launchctl|systemctl|schtasks)\b/, reason: "Installs persistent jobs/services" },
  { re: /\b(eval|exec)\s/, reason: "eval/exec of dynamic code" },
  { re: /\b(printenv|env)\s*($|[|;&>])|\bset\s*($|\|)|\bexport\s+-p\b/, reason: "Dumps environment (may contain secrets)", critical: true },
  { re: /\bsecurity\s+(find-generic-password|find-internet-password|dump-keychain)\b/, reason: "Reads the keychain" },
  { re: /\bhistory\b|\.(bash|zsh)_history\b/, reason: "Reads shell history" },
];

const LOW_COMMANDS = new Set([
  "ls", "pwd", "cat", "head", "tail", "wc", "grep", "rg", "ag", "find", "tree", "file", "stat", "du", "df",
  "echo", "printf", "which", "whereis", "type", "date", "uname", "whoami", "basename", "dirname", "realpath",
  "sort", "uniq", "cut", "tr", "diff", "cmp", "less", "more", "jq", "true", "false", "test", "[",
]);
const LOW_GIT = new Set(["status", "log", "diff", "show", "branch", "remote", "rev-parse", "ls-files", "blame", "describe", "shortlog", "tag"]);
const GIT_MUTATING_FLAGS_RE = /\s-(d|D|m|M)\b|--delete|--set-url|\badd\b|\bremove\b|\brename\b/;
const IN_PLACE_RE = /(^|\s)(-i|--in-place)\b/;
const VERSION_QUERY_RE = /^(node|npm|pnpm|yarn|bun|deno|python3?|pip3?|go|cargo|rustc|java|ruby|tsc|git|claude|codex|gemini)\s+(-v|--version|version)$/;
/**
 * macOS `open` of a web page or an app ("open https://instagram.com", "open -a Spotify"): what a
 * voice command like "open Instagram" turns into. Only URLs and app names, never a file: opening
 * a .command or .app file can run it.
 */
const OPEN_RES: readonly RegExp[] = [
  /^open\s+(-g\s+)?("https?:\/\/[^"\s]*"|'https?:\/\/[^'\s]*'|https?:\/\/\S+)$/,
  /^open\s+(-g\s+)?-[ab]\s+("[^"\/]+"|'[^'\/]+'|[^\s\/]+)(\s+("https?:\/\/[^"\s]*"|https?:\/\/\S+))?$/,
];
const MEDIUM_AUTO_RES: readonly RegExp[] = [
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(test|build|lint|typecheck|check|format|fmt|ci)[:\w-]*(\s|$)/,
  /^npx\s+(--no-install\s+)?(vitest|jest|tsc|eslint|prettier|playwright\s+test|biome)(\s|$)/,
  /^(vitest|jest|tsc|eslint|prettier|biome|ruff|black|mypy|pytest|flake8|rubocop|rspec)(\s|$)/,
  /^python3?\s+-m\s+(pytest|unittest|mypy|ruff|black)(\s|$)/,
  /^(go\s+(test|build|vet|fmt)|gofmt|cargo\s+(test|build|check|clippy|fmt)|make\s+(test|build|lint|check)|mvn\s+(test|verify|package)|(\.\/gradlew|gradle)\s+(test|build))(\s|$)/,
  /^git\s+(add|commit|stash(\s+push)?|switch|checkout\s+-b|mv)(\s|$)/,
  /^(mkdir|touch|cp|mv)\s/,
];
const SUBSTITUTION_RE = /\$\(|`/;
const SAFE_SINKS_RE = /^(\/dev\/(null|stdout|stderr)|&\d)$/;

/** Split on && || ; | and newlines (quotes are not parsed; good enough to classify). */
function splitCommands(cmd: string): string[] {
  return cmd.split(/&&|\|\||;|\n|\|/).map((s) => s.trim()).filter(Boolean);
}

function stripEnvPrefix(c: string): string {
  return c.replace(/^(\s*[A-Za-z_][A-Za-z0-9_]*=("[^"]*"|'[^']*'|\S*)\s+)+/, "").replace(/^(command|time|nice)\s+/, "");
}

const unquote = (s: string): string => s.replace(/^["']|["']$/g, "");

/** Redirection targets: `> file`, `>> file`, `tee file`. */
function writeTargets(cmd: string): string[] {
  const redirects = [...cmd.matchAll(/(?:^|[^0-9&>])>>?\s*("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map((m) => unquote(m[1] ?? ""));
  const tees = [...cmd.matchAll(/\btee\s+(?:-a\s+)?("[^"]+"|'[^']+'|[^\s;&|]+)/g)].map((m) => unquote(m[1] ?? ""));
  return [...redirects, ...tees].filter((t) => t && !SAFE_SINKS_RE.test(t));
}

const PATH_SINKS_RE = /^\/dev\/(null|stdin|stdout|stderr)$/;

/** Path-like arguments (absolute, home, or with a parent segment) that resolve outside the workspace. */
function outsideReadPaths(cmd: string, workspace: string): string[] {
  const args = splitCommands(cmd).flatMap((c) => stripEnvPrefix(c).split(/\s+/).slice(1));
  return args
    .map((a) => unquote(a.replace(/^-[^=]*=/, "")))
    // Absolute, home-relative, or any path with a ".." segment (./../../x resolves outside too).
    .filter((a) => (/^(\/|~)/.test(a) || /(^|\/)\.\.(\/|$)/.test(a)) && !PATH_SINKS_RE.test(a))
    .filter((a) => !isInside(workspace, a.replace(/^~/, homedir())));
}

function classifySingle(c: string): { risk: Risk; auto: boolean } {
  const s = stripEnvPrefix(c);
  const words = s.split(/\s+/);
  const head = basename(words[0] ?? "");
  if (VERSION_QUERY_RE.test(s)) return { risk: "low", auto: true };
  if (head === "git" && LOW_GIT.has(words[1] ?? "") && !GIT_MUTATING_FLAGS_RE.test(s)) return { risk: "low", auto: true };
  if ((LOW_COMMANDS.has(head) || head === "sed") && !IN_PLACE_RE.test(s)) return { risk: "low", auto: true };
  if (OPEN_RES.some((re) => re.test(s))) return { risk: "low", auto: true };
  if (MEDIUM_AUTO_RES.some((re) => re.test(s))) return { risk: "medium", auto: true };
  // Installs and unknown commands may fetch code or run scripts: ask, never auto-approve.
  return { risk: "medium", auto: false };
}

function highRisk(cmd: string, workspace: string): { reason: string; critical: boolean } | null {
  // A critical match wins: "sudo rm -rf /" is privilege escalation, not just a delete.
  const rule = HIGH_RULES.find((r) => r.critical && r.re.test(cmd)) ?? HIGH_RULES.find((r) => r.re.test(cmd));
  if (rule) return { reason: rule.reason, critical: rule.critical ?? false };
  const tokens = cmd.split(/[\s;&|<>()"'`=]+/).filter(Boolean);
  if (tokens.some(isSecretPath)) return { reason: "Touches a secrets file (.env, keys, credentials)", critical: true };
  const outside = writeTargets(cmd).find((t) => !isInside(workspace, t.replace(/^~/, homedir())));
  return outside ? { reason: `Writes outside the workspace: ${outside}`, critical: false } : null;
}

export function classifyBash(command: string, workspace: string): Pick<Classification, "risk" | "reason" | "autoApprovable" | "critical"> {
  const cmd = command.trim();
  const high = highRisk(cmd, workspace);
  if (high) return { risk: "high", reason: high.reason, autoApprovable: false, ...(high.critical ? { critical: true } : {}) };
  if (SUBSTITUTION_RE.test(cmd)) return { risk: "medium", reason: "Command substitution", autoApprovable: false };
  const outside = outsideReadPaths(cmd, workspace)[0];
  if (outside) return { risk: "medium", reason: `Reads outside the workspace: ${outside}`, autoApprovable: false };
  const parts = splitCommands(cmd).map(classifySingle);
  const auto = parts.every((p) => p.auto);
  const risk: Risk = parts.some((p) => p.risk === "medium") || writeTargets(cmd).length > 0 ? "medium" : "low";
  return { risk, autoApprovable: auto, reason: risk === "medium" && !auto ? "Not on the known-safe command list" : undefined };
}

export function bashRememberKey(command: string): string {
  const first = splitCommands(stripEnvPrefix(command.trim()))[0] ?? "";
  return `Bash:${first.split(/\s+/).slice(0, 2).join(" ")}`;
}
