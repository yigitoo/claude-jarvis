import { describe, expect, it } from "vitest";
import { stripDigest } from "./markdown";

describe("stripDigest", () => {
  it("drops a trailing ## Digest section", () => {
    expect(stripDigest("WhatsApp'ı açtım.\n\n## Digest\n\n- **Kararlar:** Yok.\n- **Takip:** Yok.")).toBe("WhatsApp'ı açtım.");
  });
  it("keeps a section after the digest", () => {
    expect(stripDigest("Done.\n\n## Digest\n- a\n\n## Notes\nkeep")).toBe("Done.\n\n## Notes\nkeep");
  });
  it("leaves a reply without a digest alone", () => {
    expect(stripDigest("Plain answer about a digest function.")).toBe("Plain answer about a digest function.");
  });
  it("turns a digest-only text into nothing", () => {
    expect(stripDigest("## Digest\n- a")).toBe("");
  });
});
