import { describe, expect, it } from "vitest";
import type { Approval } from "@superskill/protocol";
import { parseResolveArgs, resolvedLine, timeLeft } from "../src/cli/commands/approvals.js";

const a: Approval = {
  id: "apr_1", taskId: "tsk_1", tool: "Bash", summary: "Run: npm install zod", input: {}, risk: "medium",
  createdAt: "2026-12-06T10:00:00Z", expiresAt: "2026-12-06T10:10:00Z", status: "allowed",
} as Approval;

describe("jarvis approvals", () => {
  it("says how long is left", () => {
    const now = Date.parse("2026-12-06T10:05:30Z");
    expect(timeLeft(a.expiresAt, now)).toBe("4m left");
    expect(timeLeft("2026-12-06T10:06:00Z", now)).toBe("30s left");
    expect(timeLeft("2026-12-06T10:00:00Z", now)).toBe("expired");
  });

  it("parses --remember and --message", () => {
    expect(parseResolveArgs([])).toEqual({ remember: false });
    expect(parseResolveArgs(["--remember"])).toEqual({ remember: true });
    expect(parseResolveArgs(["-m", "use staging"])).toEqual({ remember: false, message: "use staging" });
    expect(() => parseResolveArgs(["-m"])).toThrow(/usage/);
    expect(() => parseResolveArgs(["--yes"])).toThrow(/usage/);
  });

  it("reports what happened, including an earlier answer and a high-risk remember", () => {
    expect(resolvedLine(a, "allow", false)).toBe("Allowed: Run: npm install zod");
    expect(resolvedLine(a, "allow", true)).toMatch(/rest of this task/);
    expect(resolvedLine({ ...a, risk: "high" }, "allow", true)).toMatch(/not remembered/);
    expect(resolvedLine({ ...a, status: "expired" }, "deny", false)).toBe("Already expired: Run: npm install zod");
  });
});

describe("adminFailure", () => {
  it("uses the problem's detail, then its title, then the raw reply", async () => {
    const { adminFailure } = await import("../src/admin/client.js");
    const json = (b: unknown, status = 404) => new Response(JSON.stringify(b), { status });
    expect((await adminFailure("POST", "/x", json({ title: "Not found", detail: "Approval not found" }))).message).toBe("Approval not found");
    expect((await adminFailure("POST", "/x", json({ title: "Conflict" }, 409))).message).toBe("Conflict");
    const raw = await adminFailure("GET", "/x", new Response("boom", { status: 500 }));
    expect(raw.message).toBe("GET /x -> 500 boom");
    expect(raw.status).toBe(500);
  });
});
