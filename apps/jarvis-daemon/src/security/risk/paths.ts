import { isAbsolute, relative, resolve } from "node:path";
import type { ToolInput } from "./types.js";

const SECRET_FILE_RE =
  /(^|[\\/])(\.env(\.[^\\/]*)?|\.envrc|\.npmrc|\.pypirc|\.netrc|\.pgpass|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|[^\\/]*\.(pem|key|p12|pfx|keystore|jks)|credentials(\.json)?|secrets?(\.[a-z]+)?|\.git-credentials|service-account[^\\/]*\.json|\.aws[\\/][^\\/]*|\.ssh[\\/][^\\/]*|\.gnupg[\\/][^\\/]*|\.docker[\\/]config\.json|\.kube[\\/]config)$/i;
const SECRET_TEMPLATE_RE = /\.env\.(example|sample|template)$/i;
/** Paths whose modification changes what is allowed to run (privilege escalation). */
const CONTROL_FILE_RE =
  /(^|[\\/])(\.git[\\/](hooks|config)|\.claude[\\/](settings[^\\/]*\.json|hooks[\\/])|\.mcp\.json$|\.codex[\\/]config\.toml$|\.gemini[\\/]settings\.json$|\.vscode[\\/]tasks\.json$|\.husky[\\/]|\.github[\\/]workflows[\\/]|\.gitlab-ci\.ya?ml$|\.circleci[\\/])/i;
const FILE_PATH_KEYS = ["file_path", "path", "notebook_path"] as const;

export function isSecretPath(p: string): boolean {
  return !SECRET_TEMPLATE_RE.test(p) && SECRET_FILE_RE.test(p);
}

export function isControlPath(p: string): boolean {
  return CONTROL_FILE_RE.test(p);
}

export function isInside(root: string, p: string): boolean {
  const rel = relative(resolve(root), resolve(root, p));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

export function filePathOf(input: ToolInput): string | null {
  for (const k of FILE_PATH_KEYS) {
    const v = input[k];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return null;
}

export function displayPath(workspace: string, p: string): string {
  const abs = resolve(workspace, p);
  return isInside(workspace, abs) ? relative(workspace, abs) || "." : abs;
}
