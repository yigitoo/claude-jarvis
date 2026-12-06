import { describe, expect, it } from "vitest";
import type { Artifact } from "@superskill/protocol";
import { artifactCommand, pickArtifact } from "./artifactCommand";

const art = (id: string, title: string, updatedAt: string) => ({ id, title, updatedAt }) as Artifact;

describe("artifactCommand", () => {
  it.each([
    ["son artefaktı aç", "show"],
    ["artefaktı göster", "show"],
    ["show the last artifact", "show"],
    ["artefakt", "show"],
    ["satışlar için bir artefakt yap", "make"],
    ["create an artifact of the test results", "make"],
    ["whatsapp ı aç", null],
    ["artefakt nedir, bana anlatır mısın biraz detaylı", null],
  ])("%s -> %s", (text, want) => {
    expect(artifactCommand(text)).toBe(want);
  });

  it("picks the one named by title, else the newest", () => {
    const list = [art("a", "Sales by month", "2026-12-01T00:00:00Z"), art("b", "Test raporu", "2026-12-05T00:00:00Z")];
    expect(pickArtifact(list, "sales artefaktını aç")?.id).toBe("a");
    expect(pickArtifact(list, "son artefaktı aç")?.id).toBe("b");
    expect(pickArtifact([], "aç")).toBeNull();
  });
});
