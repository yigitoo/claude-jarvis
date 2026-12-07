/**
 * The docs at jarvis.yigito.com/docs, built from the repository on every deploy: guides from the
 * markdown files below, the CLI reference from the daemon's own help table, and the skill index
 * from skills/<name>/SKILL.md. Nothing is copied by hand, so a merged change is a published one.
 *
 * Adding a markdown file under docs/ or an app README? test/docs.test.ts fails until it is listed
 * here (published) or in UNPUBLISHED (kept in the repo only), so nothing is skipped by accident.
 */
export interface DocSource {
  slug: string;
  title: string;
  /** Repository-relative markdown file. */
  file: string;
  /** One line under the title and in the docs index. */
  summary: string;
}

export interface DocGroup {
  title: string;
  pages: readonly (DocSource | GeneratedDoc)[];
}

/** A page rendered from code rather than a markdown file. */
export interface GeneratedDoc {
  slug: string;
  title: string;
  summary: string;
  generated: "cli" | "skills";
}

export const DOC_GROUPS: readonly DocGroup[] = [
  {
    title: "Start",
    pages: [
      { slug: "getting-started", title: "Getting started", file: "docs/jarvis/getting-started.md", summary: "Install, set up, pair a phone and give Jarvis its first task." },
      { slug: "local-test", title: "First run checklist", file: "docs/jarvis/LOCAL-TEST.md", summary: "Step by step through a first real run on a Mac, with what to expect." },
      { slug: "server", title: "Jarvis on your own server", file: "docs/jarvis/server.md", summary: "Run Jarvis on a VPS and reach it over SSH only: connect, run, approvals." },
      { slug: "faq", title: "FAQ", file: "docs/FAQ.md", summary: "Short answers to the questions people ask first." },
    ],
  },
  {
    title: "Reference",
    pages: [
      { slug: "cli", title: "The jarvis command", generated: "cli", summary: "Every command, option and example, from the CLI's own help." },
      { slug: "daemon", title: "Daemon", file: "apps/jarvis-daemon/README.md", summary: "The local service: security model, configuration, HTTP API." },
      { slug: "app", title: "Phone app", file: "apps/jarvis-app/README.md", summary: "The PWA you talk to: screens, voice, approvals, pairing." },
      { slug: "desktop", title: "Desktop app", file: "apps/jarvis-desktop/README.md", summary: "The macOS app: window, menu bar, HUD and one-click pairing." },
      { slug: "android", title: "Android app", file: "apps/jarvis-android/README.md", summary: "The installable APK: notifications with Allow and Deny, and a live connection." },
    ],
  },
  {
    title: "Skills",
    pages: [
      { slug: "skills", title: "Skill index", generated: "skills", summary: "Every skill in the pack and when an agent reaches for it." },
      { slug: "install-skills", title: "Installing the skills", file: "docs/INSTALL.md", summary: "Use the skill pack on its own, in any agent that reads SKILL.md." },
      { slug: "workflow", title: "Workflow", file: "docs/WORKFLOW.md", summary: "A run end to end: the pipeline, its gates and one work order." },
      { slug: "philosophy", title: "Philosophy", file: "docs/PHILOSOPHY.md", summary: "The opinions behind the pack, and when to overrule them." },
    ],
  },
  {
    title: "Project",
    pages: [{ slug: "changelog", title: "Changelog", file: "CHANGELOG.md", summary: "What changed in each release." }],
  },
];

/**
 * Markdown that stays in the repository only: plans, research notes, dated test logs and
 * evaluation records. They are for contributors, not for people using Jarvis.
 */
export const UNPUBLISHED: readonly string[] = [
  "docs/PLAN.md",
  "docs/jarvis/audit-2026-12-07.md",
  "docs/jarvis/shared-hub.md",
  "docs/jarvis/e2e-real-run-2026-12-04.md",
  "docs/jarvis/speech-real-run-2026-12-04.md",
];

export const ALL_DOCS = DOC_GROUPS.flatMap((g) => g.pages);
export const isGenerated = (d: DocSource | GeneratedDoc): d is GeneratedDoc => "generated" in d;
export const MARKDOWN_DOCS = ALL_DOCS.filter((d): d is DocSource => !isGenerated(d));
