import { describe, expect, it } from "vitest";
import { base32Decode, parseTotp, totpCode } from "../src/vault/totp.js";

// RFC 6238 appendix B: the SHA-1 key is the ASCII "12345678901234567890".
const RFC_KEY = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("TOTP", () => {
  it("decodes base32 with spaces, dashes and padding", () => {
    expect(base32Decode("gezd gnbv-gy3tqojq====").toString()).toBe("1234567890");
    expect(() => base32Decode("not!base32")).toThrow(/base32/);
  });

  it.each([
    [59, "94287082"],
    [1111111109, "07081804"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ])("matches RFC 6238 at T=%i", (t, code) => {
    const p = { ...parseTotp(RFC_KEY), digits: 8 };
    expect(totpCode(p, t * 1000).code).toBe(code);
  });

  it("reads otpauth URIs and says how long a code lasts", () => {
    const p = parseTotp(`otpauth://totp/Site:me?secret=${RFC_KEY}&issuer=Site&digits=8&period=60&algorithm=SHA256`);
    expect(p).toMatchObject({ digits: 8, period: 60, algorithm: "sha256" });
    expect(totpCode(parseTotp(RFC_KEY), 59_000)).toMatchObject({ code: "287082", expiresIn: 1 });
    expect(() => parseTotp("otpauth://hotp/x?secret=" + RFC_KEY)).toThrow(/time-based/);
    expect(() => parseTotp("AAAA")).toThrow(/too short/);
  });
});
