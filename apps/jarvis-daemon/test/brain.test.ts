import { describe, expect, it } from "vitest";
import { join } from "node:path";
import type { Task } from "@superskill/protocol";
import { BrainStore } from "../src/brain/brain-store.js";
import { brainContext } from "../src/brain/context.js";
import { extractDigestSection, writeTaskDigest } from "../src/brain/digest.js";
import { extractLinks, parsePage, serializePage } from "../src/brain/markdown.js";
import { InvalidSlugError, normalizeSlug } from "../src/brain/slug.js";
import { FakeClock, tmpDir } from "./helpers.js";

function brain() {
  const t = tmpDir();
  return { store: new BrainStore(join(t.dir, "brain"), new FakeClock()), ...t };
}

describe("markdown pages", () => {
  it("round-trips frontmatter and extracts wikilinks", () => {
    const md = serializePage({ title: 'Auth: "JWT" or sessions?', type: "decision" }, "See [[projects/acme]] and [[people/ada|Ada]] and [[projects/acme#x]].");
    const { meta, body } = parsePage(md);
    expect(meta.title).toBe('Auth: "JWT" or sessions?');
    expect(meta.type).toBe("decision");
    expect(extractLinks(body)).toEqual(["projects/acme", "people/ada"]);
  });

  it("validates slugs (no traversal)", () => {
    expect(normalizeSlug("Projects/Acme.md")).toBe("projects/acme");
    expect(() => normalizeSlug("../etc/passwd")).toThrow(InvalidSlugError);
    expect(() => normalizeSlug("a/../../b")).toThrow(InvalidSlugError);
    expect(() => normalizeSlug("/abs")).not.toThrow();
  });
});

describe("brain store", () => {
  it("puts, gets, searches and computes backlinks", () => {
    const { store, cleanup } = brain();
    store.put("projects/acme", { title: "Acme", type: "project", body: "# Acme\n\nPayments platform in TypeScript." });
    store.put("decisions/auth", { title: "Use passkeys", type: "decision", body: "For [[projects/acme]] we chose passkeys over passwords." });
    store.put("people/ada", { body: "# Ada\n\nOwns billing." });
    expect(store.count()).toBe(3);
    expect(store.get("projects/acme")?.backlinks).toEqual(["decisions/auth"]);
    expect(store.get("people/ada")?.page.title).toBe("Ada");
    expect(store.search("passkeys").map((p) => p.slug)).toEqual(["decisions/auth"]);
    expect(store.search("passkeys billing")).toEqual([]);
    expect(store.search("acme")[0]?.slug).toBe("projects/acme");
    expect(store.get("nope")).toBeNull();
    cleanup();
  });

  it("builds bounded context for prompts", () => {
    const { store, cleanup } = brain();
    store.put("decisions/db", { title: "Postgres", body: "We use Postgres for billing. ".repeat(200) });
    const ctx = brainContext(store, "add a billing report", { pages: 3, chars: 500 });
    expect(ctx).toContain("Postgres");
    expect(ctx.length).toBeLessThanOrEqual(500);
    expect(brainContext(store, "unrelated zebra", { pages: 3, chars: 500 })).toBe("");
    cleanup();
  });
});

describe("task digests", () => {
  const task: Task = {
    id: "t_1",
    workspaceId: "acme",
    prompt: "Add a login page",
    mode: "build",
    status: "succeeded",
    title: "Add a login page",
    createdAt: "2026-12-04T10:00:00.000Z",
    updatedAt: "2026-12-04T10:05:00.000Z",
    createdBy: "d_1",
    continueTaskId: null,
    result: "Done. Login page added.\n\n## Digest\n- Decision: passkeys\n- Follow-up: add rate limit\n\n## Other\nignored",
    error: null,
    usage: null,
    agent: "claude-code",
  };

  it("prefers the agent's own ## Digest section", () => {
    expect(extractDigestSection(task.result)).toBe("- Decision: passkeys\n- Follow-up: add rate limit");
    expect(extractDigestSection("no digest here")).toBeNull();
  });

  it("writes tasks/<date>-<slug> linked to projects/<workspace>", () => {
    const { store, cleanup } = brain();
    const slug = writeTaskDigest(store, task, { id: "acme", name: "Acme", path: "/x/acme" }, ["src/login.tsx"]);
    expect(slug).toBe("tasks/2026-12-04-add-a-login-page");
    const page = store.get(slug);
    expect(page?.markdown).toContain("## Digest");
    expect(page?.markdown).toContain("Follow-up: add rate limit");
    expect(page?.markdown).not.toContain("ignored");
    expect(page?.markdown).toContain("`src/login.tsx`");
    expect(store.get("projects/acme")?.backlinks).toContain(slug);
    expect(writeTaskDigest(store, { ...task, result: "plain summary" }, { id: "acme", name: "Acme", path: "/x" }, [])).toBe(`${slug}-2`);
    expect(store.get(`${slug}-2`)?.markdown).toContain("## Outcome");
    cleanup();
  });
});
