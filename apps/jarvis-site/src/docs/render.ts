/**
 * Markdown -> HTML for /docs. Links between published files become /docs links, other repository
 * links point at GitHub, images load from the raw repository, and every h2/h3 gets an anchor so
 * the "On this page" list and deep links work.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked, type Tokens } from "marked";
import { MARKDOWN_DOCS } from "./sources";

/** The repository root: the first parent with skills/ and apps/ (the build bundles this file elsewhere). */
function findRoot(): string {
  for (const start of [dirname(fileURLToPath(import.meta.url)), process.cwd()]) {
    let dir = start;
    for (let i = 0; i < 8; i++) {
      if (existsSync(join(dir, "skills")) && existsSync(join(dir, "apps"))) return dir;
      dir = dirname(dir);
    }
  }
  throw new Error("cannot find the repository root (a folder with skills/ and apps/)");
}
export const ROOT = findRoot();
const REPO = "https://github.com/yigitoo/claude-jarvis";
const BLOB = `${REPO}/blob/main`;
const TREE = `${REPO}/tree/main`;
const RAW = "https://raw.githubusercontent.com/yigitoo/claude-jarvis/main";

export interface Heading {
  depth: 2 | 3;
  text: string;
  id: string;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Where a link in `fromFile` should go on the site. */
export function resolveHref(href: string, fromFile: string, image = false): string {
  if (/^(https?:|mailto:|#|\/)/.test(href)) return href;
  const [path = "", hash = ""] = href.split("#");
  const repoPath = normalize(join(dirname(fromFile), path)).replace(/\\/g, "/").replace(/^\.\//, "");
  const anchor = hash ? `#${hash}` : "";
  if (image) return `${RAW}/${repoPath}`;
  const doc = MARKDOWN_DOCS.find((d) => d.file === repoPath);
  if (doc) return `/docs/${doc.slug}${anchor}`;
  const isDir = path.endsWith("/") || (existsSync(join(ROOT, repoPath)) && !/\.[a-z0-9]+$/i.test(repoPath));
  return `${isDir ? TREE : BLOB}/${repoPath}${anchor}`;
}

export function renderMarkdown(markdown: string, fromFile: string): { html: string; headings: Heading[]; title: string } {
  const headings: Heading[] = [];
  const seen = new Map<string, number>();
  let title = "";
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens);
        if (token.depth === 1) {
          // The page header shows the title; the file's own h1 is dropped.
          title ||= token.text;
          return "";
        }
        const base = slugify(token.text) || "section";
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        const id = n ? `${base}-${n}` : base;
        if (token.depth === 2 || token.depth === 3) headings.push({ depth: token.depth, text: token.text.replace(/[`*_]/g, ""), id });
        return `<h${token.depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${token.depth}>\n`;
      },
      link(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Link) {
        const href = resolveHref(token.href, fromFile);
        const external = /^https?:/.test(href) && !href.startsWith("https://jarvis.yigito.com");
        const t = token.title ? ` title="${escapeHtml(token.title)}"` : "";
        return `<a href="${escapeHtml(href)}"${t}${external ? ' rel="noopener"' : ""}>${this.parser.parseInline(token.tokens)}</a>`;
      },
      image(token: Tokens.Image) {
        return `<img src="${escapeHtml(resolveHref(token.href, fromFile, true))}" alt="${escapeHtml(token.text)}" loading="lazy" decoding="async">`;
      },
      table(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Table) {
        const cell = (c: Tokens.TableCell, tag: "th" | "td") => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
        const body = token.rows.map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`).join("");
        // Wide tables scroll inside their own box instead of widening the page.
        return `<div class="table-wrap"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
      },
    },
  });
  const html = marked.parse(markdown, { async: false }) as string;
  return { html, headings, title };
}

export function readRepoFile(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}

export interface SkillInfo {
  name: string;
  description: string;
}

/** Every skills/<name>/SKILL.md, from its front matter. */
export function readSkills(): SkillInfo[] {
  const dir = join(ROOT, "skills");
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "SKILL.md")))
    .map((d) => {
      const text = readFileSync(join(dir, d.name, "SKILL.md"), "utf8");
      const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
      const description = (fm.match(/^description:\s*(.*)$/m)?.[1] ?? "").replace(/^["']|["']$/g, "").trim();
      return { name: d.name, description };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
