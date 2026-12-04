/**
 * Secret redaction for anything that leaves the computer (approval inputs, events, audit).
 * Conservative: false positives (over-redaction) are acceptable, leaks are not.
 */
const R = "[REDACTED]";

const PATTERNS: Array<[RegExp, string]> = [
  // PEM private keys
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, R],
  // Authorization headers / bearer tokens
  [/\b(authorization\s*[:=]\s*)(bearer|basic|token)\s+[^\s"'`]+/gi, `$1$2 ${R}`],
  [/\bbearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, `Bearer ${R}`],
  // Well-known token shapes
  [/\bsk-ant-[A-Za-z0-9_-]{10,}/g, R],
  [/\bsk-[A-Za-z0-9_-]{20,}/g, R],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, R],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, R],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/g, R],
  [/\bAKIA[0-9A-Z]{16}\b/g, R],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, R],
  [/\bnpm_[A-Za-z0-9]{30,}/g, R],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, R], // JWT
  // URL credentials: scheme://user:pass@host
  [/\b([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, `$1${R}@`],
  // env-like assignments with secret-ish names: FOO_TOKEN=..., export API_KEY="..."
  [
    /\b([A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD|CREDENTIALS?|AUTH|COOKIE|SESSION)[A-Za-z0-9_]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s"'`;&|]+)/gi,
    `$1$2${R}`,
  ],
  // CLI flags: --token xyz, --password=xyz, -p xyz is too ambiguous to touch
  [/(--(?:token|password|passwd|secret|api-key|apikey|auth)[= ])("[^"]*"|'[^']*'|\S+)/gi, `$1${R}`],
];

export function redactString(s: string): string {
  let out = s;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

const SECRET_KEY_RE = /(key|token|secret|password|passwd|credential|auth|cookie|session)/i;

/** Deep-redact a JSON-like value. Object keys that look secret get their values replaced. */
export function redact<T>(value: T, depth = 0): T {
  if (depth > 20) return "[TRUNCATED]" as T;
  if (typeof value === "string") return redactString(value) as T;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_RE.test(k) && (typeof v === "string" || typeof v === "number") && String(v).length > 0) {
        out[k] = R;
      } else {
        out[k] = redact(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}
