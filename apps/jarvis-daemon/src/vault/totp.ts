import { createHmac } from "node:crypto";

export interface TotpParams {
  /** The shared key (decoded from base32). */
  key: Buffer;
  digits: number;
  period: number;
  algorithm: "sha1" | "sha256" | "sha512";
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32 (spaces, dashes and padding ignored, any case). Throws on other characters. */
export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = BASE32.indexOf(ch);
    if (i < 0) throw new Error(`"${ch}" is not a base32 character`);
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/**
 * What an authenticator setup gives: a base32 secret, or an otpauth://totp/... URI (its secret,
 * digits, period and algorithm are kept). Throws with a plain reason when it is neither.
 */
export function parseTotp(input: string): TotpParams {
  const text = input.trim();
  let secret = text;
  let digits = 6;
  let period = 30;
  let algorithm: TotpParams["algorithm"] = "sha1";
  if (/^otpauth:\/\//i.test(text)) {
    const url = new URL(text);
    if (url.host.toLowerCase() !== "totp") throw new Error("Only time-based (TOTP) codes are supported");
    secret = url.searchParams.get("secret") ?? "";
    digits = Number(url.searchParams.get("digits") ?? 6);
    period = Number(url.searchParams.get("period") ?? 30);
    const alg = (url.searchParams.get("algorithm") ?? "SHA1").toLowerCase();
    if (alg !== "sha1" && alg !== "sha256" && alg !== "sha512") throw new Error(`Unsupported algorithm ${alg}`);
    algorithm = alg;
  }
  if (!Number.isInteger(digits) || digits < 6 || digits > 8) throw new Error("Codes must have 6 to 8 digits");
  if (!Number.isInteger(period) || period < 10 || period > 300) throw new Error("The period must be 10 to 300 seconds");
  const key = base32Decode(secret);
  if (key.length < 10) throw new Error("That secret is too short to be an authenticator key");
  return { key, digits, period, algorithm };
}

/** The code at a time (RFC 6238), and how many seconds it stays valid. */
export function totpCode(p: TotpParams, nowMs: number): { code: string; expiresIn: number } {
  const step = Math.floor(nowMs / 1000 / p.period);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac(p.algorithm, p.key).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const bin = ((mac[offset]! & 0x7f) << 24) | (mac[offset + 1]! << 16) | (mac[offset + 2]! << 8) | mac[offset + 3]!;
  const code = String(bin % 10 ** p.digits).padStart(p.digits, "0");
  return { code, expiresIn: p.period - (Math.floor(nowMs / 1000) % p.period) };
}
