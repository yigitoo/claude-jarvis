import { describe, expect, it } from "vitest";
import { imageMime, viewerKind } from "./kind";

describe("viewer kind", () => {
  it("opens documents, tables and pictures in viewers and text in the editor", () => {
    expect(viewerKind("docs/report.PDF")).toBe("pdf");
    expect(viewerKind("data/q4.xlsx")).toBe("sheet");
    expect(viewerKind("data/q4.csv")).toBe("csv");
    expect(viewerKind("brief.docx")).toBe("docx");
    expect(viewerKind("logo.png")).toBe("image");
    expect(viewerKind("notes.txt")).toBeNull();
    expect(viewerKind("src/app.ts")).toBeNull();
    expect(viewerKind(".pdf")).toBeNull();
    expect(imageMime("a.jpg")).toBe("image/jpeg");
  });
});
