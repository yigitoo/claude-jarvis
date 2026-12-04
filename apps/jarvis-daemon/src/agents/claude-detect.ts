import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

const SDK_PACKAGE = "@anthropic-ai/claude-agent-sdk";

/** Locate the native Claude Code binary the Agent SDK ships as a per-platform optional dependency. */
export function findClaudeBinary(): string | null {
  const require = createRequire(import.meta.url);
  const { platform, arch } = process;
  const ext = platform === "win32" ? ".exe" : "";
  const candidates = platform === "linux" ? [`${SDK_PACKAGE}-linux-${arch}`, `${SDK_PACKAGE}-linux-${arch}-musl`] : [`${SDK_PACKAGE}-${platform}-${arch}`];
  for (const pkg of candidates) {
    try {
      const p = require.resolve(`${pkg}/claude${ext}`);
      if (existsSync(p)) return p;
    } catch {
      // Not installed for this platform; try the next candidate.
    }
  }
  return null;
}

export interface AuthHint {
  /** null = could not tell (e.g. macOS keychain). */
  signedIn: boolean | null;
  detail: string;
}

const ENV_AUTH: ReadonlyArray<[string, string]> = [
  ["ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY is set"],
  ["CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN is set"],
  ["CLAUDE_CODE_USE_BEDROCK", "Amazon Bedrock configured"],
  ["CLAUDE_CODE_USE_VERTEX", "Google Vertex AI configured"],
  ["CLAUDE_CODE_USE_FOUNDRY", "Microsoft Foundry configured"],
];

/** Best-effort sign-in check without starting a session. */
export function claudeAuthHint(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): AuthHint {
  const fromEnv = ENV_AUTH.find(([k]) => env[k]);
  if (fromEnv) return { signedIn: true, detail: fromEnv[1] };
  if (existsSync(join(home, ".claude", ".credentials.json"))) return { signedIn: true, detail: "Claude Code credentials found" };
  try {
    const j = JSON.parse(readFileSync(join(home, ".claude.json"), "utf8")) as Record<string, unknown>;
    if (j.oauthAccount) return { signedIn: true, detail: "Claude Code account found (~/.claude.json)" };
  } catch {
    // No ~/.claude.json: fall through.
  }
  return { signedIn: null, detail: "No Claude sign-in found. Run `claude` once and /login (or set ANTHROPIC_API_KEY)." };
}
