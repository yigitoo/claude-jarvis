/** Characters for generated passwords (look-alikes left out of the default set). */
const SETS = {
  lower: "abcdefghijkmnopqrstuvwxyz",
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  digits: "23456789",
  symbols: "!#$%&*+-=?@^_~",
};

export interface PasswordOptions {
  length: number;
  symbols: boolean;
}

/** A uniform random index below n, from crypto (rejection sampling: no modulo bias). */
function randomBelow(n: number, rand: (buf: Uint32Array) => Uint32Array): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    rand(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

/**
 * A strong random password: at least one of each chosen kind of character, the rest from all of
 * them, shuffled. Uses the browser's CSPRNG.
 */
export function generatePassword(o: PasswordOptions = { length: 20, symbols: true }, rand: (buf: Uint32Array) => Uint32Array = (b) => crypto.getRandomValues(b)): string {
  const groups = [SETS.lower, SETS.upper, SETS.digits, ...(o.symbols ? [SETS.symbols] : [])];
  const all = groups.join("");
  const length = Math.max(groups.length, Math.min(128, Math.floor(o.length)));
  const out = groups.map((g) => g[randomBelow(g.length, rand)]!);
  while (out.length < length) out.push(all[randomBelow(all.length, rand)]!);
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, rand);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out.join("");
}

/** Rough strength from length and character variety, for the meter. */
export function strength(pw: string): "weak" | "fair" | "strong" {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const bits = pw.length * Math.log2([0, 26, 52, 62, 90][kinds] ?? 26);
  return bits >= 80 ? "strong" : bits >= 50 ? "fair" : "weak";
}

/** The site's host, for showing and matching ("github.com"). */
export function siteOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
