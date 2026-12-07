import { describe, expect, it } from "vitest";
import { generatePassword, siteOf, strength } from "./password";

describe("password generator", () => {
  it("makes passwords of the asked length with every kind of character", () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword({ length: 16, symbols: true });
      expect(pw).toHaveLength(16);
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/\d/);
      expect(pw).toMatch(/[^A-Za-z0-9]/);
    }
    expect(generatePassword({ length: 12, symbols: false })).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(generatePassword({ length: 2, symbols: true })).toHaveLength(4);
  });

  it("doesn't repeat itself", () => {
    expect(new Set(Array.from({ length: 100 }, () => generatePassword())).size).toBe(100);
  });

  it("rates strength and reads a site from an address", () => {
    expect(strength("abc")).toBe("weak");
    expect(strength("Horse1234")).toBe("fair");
    expect(strength(generatePassword())).toBe("strong");
    expect(siteOf("https://www.github.com/login")).toBe("github.com");
    expect(siteOf("accounts.google.com")).toBe("accounts.google.com");
    expect(siteOf("")).toBeNull();
  });
});
