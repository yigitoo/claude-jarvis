import { describe, expect, it } from "vitest";
import { looksLikePath } from "./fileDialog";

describe("paths in replies", () => {
  it("knows a file path from other code", () => {
    for (const p of ["src/app.ts", "./docs/plan.md", "README.md", "apps/jarvis-app/src/main.tsx", "report.pdf"]) expect(looksLikePath(p)).toBe(true);
    for (const p of ["npm run build", "https://x.dev/a.js", "1.2.3", "useState", "a.b()", "--flag.x", "foo bar.ts"]) expect(looksLikePath(p)).toBe(false);
  });
});
