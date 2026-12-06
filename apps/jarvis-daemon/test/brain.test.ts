import { describe, expect, it } from "vitest";
import { join } from "node:path";
import type { Task } from "@superskill/protocol";
import { BrainStore } from "../src/brain/brain-store.js";
import { brainContext } from "../src/brain/context.js";
import { consolidateChatNotes, extractDigestSection, forgetChatLines, writeTaskDigest } from "../src/brain/digest.js";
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

  it("puts a chat's line under its project's Recent work, newest first", () => {
    const { store, cleanup } = brain();
    const slug = writeTaskDigest(store, task, { id: "acme", name: "Acme", path: "/x/acme" }, ["src/login.tsx"])!;
    expect(slug).toBe("projects/acme");
    const md = store.get(slug)!.markdown;
    expect(md).toContain("## Recent work");
    expect(md).toContain("- 2026-12-04 · Add a login page: passkeys");
    expect(writeTaskDigest(store, { ...task, id: "t_vague", result: "?\n\n## Digest\n- **Kararlar:** Mesaj belirsizdi, işlem yapılmadı." }, { id: "acme", name: "Acme", path: "/x" }, [])).toBeNull();
    expect(md).not.toContain("ignored");
    expect(store.list().filter((p) => p.slug.startsWith("tasks/"))).toEqual([]);
    // No digest and no files: nothing written.
    expect(writeTaskDigest(store, { ...task, id: "t_other", result: "plain summary" }, { id: "acme", name: "Acme", path: "/x" }, [])).toBeNull();
    cleanup();
  });

  it("keeps one line per chat, and none when nothing happened", () => {
    const { store, cleanup } = brain();
    const ws = { id: "acme", name: "Acme", path: "/x" };
    const empty = { ...task, id: "t_open", title: "WhatsApp'ı aç", result: "Açtım.\n\n## Digest\n\n- **Kararlar:** Yok.\n- **Dokunulan dosyalar:** Yok.\n- **Takip:** Yok." };
    expect(writeTaskDigest(store, empty, ws, [])).toBeNull();
    writeTaskDigest(store, task, ws, [], "t_root");
    writeTaskDigest(store, { ...task, id: "t_turn2", title: "and the rate limit" }, ws, ["src/a.ts"], "t_root");
    const md = store.get("projects/acme")!.markdown;
    expect(md.match(/chat:t_root/g)).toHaveLength(1);
    expect(md).toContain("and the rate limit");
    forgetChatLines(store, "t_root");
    expect(store.get("projects/acme")!.markdown).not.toContain("chat:t_root");
    cleanup();
  });

  it("folds old per-chat notes into their project and archives them", () => {
    const { store, cleanup } = brain();
    store.put("projects/acme", { title: "Acme", type: "project", body: "# Acme\n\nTask digests and decisions link here (see backlinks).", meta: { workspace: "acme" } });
    store.put("tasks/2026-12-01-cv", { title: "CV", type: "task-digest", body: "# CV\n\n## Digest\n\n- **Kararlar:**\n  - CV in English\n\n## Files touched\n\n- `cv.pdf`", meta: { task: "t_a", workspace: "acme" } });
    store.put("tasks/2026-12-02-open", { title: "Open", type: "task-digest", body: "# Open\n\n## Digest\n\n- Yok.", meta: { task: "t_b", workspace: "acme" } });
    store.put("tasks/2026-12-03-kept", { title: "Kept", type: "task-digest", body: "# Kept", meta: { task: "t_c", workspace: "acme" } });
    store.setPinned("tasks/2026-12-03-kept", true);
    expect(consolidateChatNotes(store)).toBe(2);
    expect(store.list().map((p) => p.slug).sort()).toEqual(["projects/acme", "tasks/2026-12-03-kept"]);
    const md = store.get("projects/acme")!.markdown;
    expect(md).toContain("- 2026-12-01 · CV: CV in English");
    expect(md).not.toContain("Open");
    expect(md).not.toContain("see backlinks");
    cleanup();
  });
});

describe("managing memory", () => {
  it("forgets a deleted conversation's digest but keeps pinned pages", () => {
    const { store, cleanup } = brain();
    store.put("tasks/a", { title: "A", type: "task-digest", body: "# A", meta: { task: "t_1" } });
    store.put("tasks/b", { title: "B", type: "task-digest", body: "# B", meta: { task: "t_1" } });
    store.put("notes/keep", { title: "Keep", body: "# Keep", meta: { task: "t_1" } });
    expect(store.setPinned("notes/keep", true)?.pinned).toBe(true);
    expect(store.get("tasks/a")?.page.taskId).toBe("t_1");
    expect(store.forgetTask("t_1").sort()).toEqual(["tasks/a", "tasks/b"]);
    expect(store.exists("notes/keep")).toBe(true);
    expect(store.pinned().map((p) => p.slug)).toEqual(["notes/keep"]);
    expect(store.setPinned("notes/keep", false)?.pinned).toBeUndefined();
    expect(store.remove("notes/keep")).toBe(true);
    expect(store.remove("notes/keep")).toBe(false);
    cleanup();
  });
});
