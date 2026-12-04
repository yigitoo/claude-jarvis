import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { ALL_DOCS, MARKDOWN_DOCS, UNPUBLISHED } from "../src/docs/sources";
import { renderMarkdown, resolveHref, readRepoFile, readSkills, ROOT } from "../src/docs/render";
import { ALL_COMMANDS } from "../../jarvis-daemon/src/cli/help";

/** User-facing markdown: docs/*.md, docs/jarvis/*.md and every app README. */
function userMarkdown(): string[] {
  const files: string[] = [];
  for (const dir of ["docs", "docs/jarvis"]) {
    for (const f of readdirSync(join(ROOT, dir))) if (f.endsWith(".md")) files.push(`${dir}/${f}`);
  }
  for (const app of readdirSync(join(ROOT, "apps"))) {
    const readme = join(ROOT, "apps", app, "README.md");
    if (existsSync(readme)) files.push(relative(ROOT, readme));
  }
  return files.sort();
}

describe("docs manifest", () => {
  test("every user-facing markdown file is published or explicitly unpublished", () => {
    const decided = new Set([...MARKDOWN_DOCS.map((d) => d.file), ...UNPUBLISHED]);
    const undecided = userMarkdown().filter((f) => !decided.has(f));
    // Fix: add the file to DOC_GROUPS (published) or UNPUBLISHED in src/docs/sources.ts.
    expect(undecided).toEqual([]);
  });

  test("every listed file exists and slugs are unique", () => {
    for (const d of MARKDOWN_DOCS) expect({ file: d.file, exists: existsSync(join(ROOT, d.file)) }).toEqual({ file: d.file, exists: true });
    const slugs = ALL_DOCS.map((d) => d.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  test("every published page renders with at least one section", () => {
    for (const d of MARKDOWN_DOCS) {
      const { html, headings } = renderMarkdown(readRepoFile(d.file), d.file);
      expect({ slug: d.slug, ok: html.length > 200 && headings.length > 0 }).toEqual({ slug: d.slug, ok: true });
    }
  });
});

describe("generated pages", () => {
  test("the CLI reference covers every command the CLI knows", () => {
    expect(ALL_COMMANDS.length).toBeGreaterThan(10);
    for (const c of ALL_COMMANDS) expect(c.summary.length).toBeGreaterThan(0);
  });

  test("the skill index reads a description for every skill folder", () => {
    const skills = readSkills();
    expect(skills.length).toBeGreaterThan(40);
    for (const s of skills) expect({ name: s.name, described: s.description.length > 20 }).toEqual({ name: s.name, described: true });
  });
});

describe("links", () => {
  test("links between published files stay on the site; others go to GitHub", () => {
    expect(resolveHref("../apps/jarvis-daemon/README.md#security-model", "docs/INSTALL.md")).toBe("/docs/daemon#security-model");
    expect(resolveHref("../examples/saas-waitlist/", "docs/WORKFLOW.md")).toBe("https://github.com/yigitoo/claude-jarvis/tree/main/examples/saas-waitlist/");
    expect(resolveHref("https://tailscale.com", "docs/FAQ.md")).toBe("https://tailscale.com");
    expect(resolveHref("shot.png", "docs/jarvis/LOCAL-TEST.md", true)).toBe("https://raw.githubusercontent.com/yigitoo/claude-jarvis/main/docs/jarvis/shot.png");
  });
});
