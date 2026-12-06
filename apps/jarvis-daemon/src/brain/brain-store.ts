import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import type { BrainPage, BrainPageDetail } from "@superskill/protocol";
import { BRAIN_EXCERPT_CHARS, BRAIN_SEARCH_DEFAULT_LIMIT } from "../constants.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { ensureDir, writeFileAtomic } from "../util/fs.js";
import { oneLine } from "../util/text.js";
import { extractLinks, firstHeading, parsePage, serializePage } from "./markdown.js";
import { scorePage, tokenize } from "./search.js";
import { normalizeSlug } from "./slug.js";

const PAGE_EXT = ".md";

/** What a page says, for its one-line excerpt: no title, headings, chat marks or workspace path. */
function excerptSource(body: string): string {
  return body
    .replace(/^#.*$/m, "")
    .replace(/^Workspace: `[^`]*`\s*$/m, "")
    .replace(/^##+\s.*$/gm, "")
    .replace(/<!--.*?-->/g, "")
    .replace(/^- \d{4}-\d{2}-\d{2} · /gm, "- ");
}

interface CachedPage {
  slug: string;
  mtimeMs: number;
  title: string;
  type?: string;
  updatedAt: string;
  meta: Record<string, string>;
  body: string;
  links: string[];
  markdown: string;
}

export interface PutPageInput {
  title?: string;
  type?: string;
  body: string;
  /** Extra frontmatter fields (workspace, agent, status...). */
  meta?: Record<string, string>;
}

/**
 * gbrain-style memory: plain Markdown files with frontmatter + [[wikilinks]] under
 * ~/.jarvis/brain. Reads scan the folder with an mtime cache (fine for thousands of
 * pages); no external services, no embeddings.
 */
export class BrainStore {
  private cache = new Map<string, CachedPage>();

  constructor(
    readonly dir: string,
    private readonly clock: Clock = systemClock,
  ) {}

  private fileFor(slug: string): string {
    return join(this.dir, ...slug.split("/")) + PAGE_EXT;
  }

  private walk(dir: string, out: string[]): void {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const p = join(dir, entry.name);
      if (entry.isDirectory()) this.walk(p, out);
      else if (entry.name.endsWith(PAGE_EXT)) out.push(p);
    }
  }

  private load(file: string): CachedPage | null {
    const slug = relative(this.dir, file).slice(0, -PAGE_EXT.length).split(sep).join("/").toLowerCase();
    const mtimeMs = statSync(file).mtimeMs;
    const hit = this.cache.get(slug);
    if (hit && hit.mtimeMs === mtimeMs) return hit;
    const markdown = readFileSync(file, "utf8");
    const { meta, body } = parsePage(markdown);
    const page: CachedPage = {
      slug,
      mtimeMs,
      title: meta.title ?? firstHeading(body) ?? slug.split("/").pop() ?? slug,
      type: meta.type,
      updatedAt: meta.updated && !Number.isNaN(Date.parse(meta.updated)) ? new Date(meta.updated).toISOString() : isoAt(mtimeMs),
      meta,
      body,
      links: extractLinks(body),
      markdown,
    };
    this.cache.set(slug, page);
    return page;
  }

  private all(): CachedPage[] {
    const files: string[] = [];
    this.walk(this.dir, files);
    return files.map((f) => this.load(f)).filter((p): p is CachedPage => p !== null);
  }

  private toPublic(p: CachedPage): BrainPage {
    return {
      slug: p.slug,
      title: p.title,
      type: p.type,
      updatedAt: p.updatedAt,
      excerpt: oneLine(excerptSource(p.body), BRAIN_EXCERPT_CHARS),
      ...(p.meta.pinned === "true" ? { pinned: true } : {}),
      ...(p.meta.task && /^[A-Za-z0-9_-]{1,64}$/.test(p.meta.task) ? { taskId: p.meta.task } : {}),
    };
  }

  count(): number {
    return this.all().length;
  }

  /** Titles of pages whose slug starts with `prefix` (e.g. "projects/"). */
  titlesUnder(prefix: string): string[] {
    return this.all()
      .filter((p) => p.slug.startsWith(prefix))
      .map((p) => p.title);
  }

  exists(slugInput: string): boolean {
    return existsSync(this.fileFor(normalizeSlug(slugInput)));
  }

  get(slugInput: string): BrainPageDetail | null {
    const slug = normalizeSlug(slugInput);
    const file = this.fileFor(slug);
    if (!existsSync(file)) return null;
    const page = this.load(file);
    if (!page) return null;
    return { page: this.toPublic(page), markdown: page.markdown, backlinks: this.backlinks(slug) };
  }

  put(slugInput: string, input: PutPageInput): BrainPage {
    const slug = normalizeSlug(slugInput);
    ensureDir(this.dir);
    const meta: Record<string, string> = {
      title: input.title ?? firstHeading(input.body) ?? slug.split("/").pop() ?? slug,
      ...(input.type ? { type: input.type } : {}),
      ...(input.meta ?? {}),
      updated: isoAt(this.clock.now()),
    };
    writeFileAtomic(this.fileFor(slug), serializePage(meta, input.body));
    const loaded = this.load(this.fileFor(slug));
    if (!loaded) throw new Error(`Failed to write brain page ${slug}`);
    return this.toPublic(loaded);
  }

  /** Deletes one page. Returns false when there was none. */
  remove(slugInput: string): boolean {
    const slug = normalizeSlug(slugInput);
    const file = this.fileFor(slug);
    if (!existsSync(file)) return false;
    rmSync(file);
    this.cache.delete(slug);
    return true;
  }

  /**
   * Moves one page out of memory into `.archive/` beside it: no longer listed, searched or read
   * by agents, but still on disk to bring back by hand. Returns false when there was none.
   */
  archive(slugInput: string): boolean {
    const slug = normalizeSlug(slugInput);
    const file = this.fileFor(slug);
    if (!existsSync(file)) return false;
    const to = join(this.dir, ".archive", ...slug.split("/")) + PAGE_EXT;
    ensureDir(dirname(to));
    renameSync(file, existsSync(to) ? to.replace(/\.md$/, `-${Date.now()}.md`) : to);
    this.cache.delete(slug);
    return true;
  }

  /** Keep a page for good (or let it go with its conversation again). Leaves `updated` alone. */
  setPinned(slugInput: string, pinned: boolean): BrainPage | null {
    const slug = normalizeSlug(slugInput);
    const file = this.fileFor(slug);
    if (!existsSync(file)) return null;
    const page = this.load(file);
    if (!page) return null;
    const meta = { ...page.meta };
    if (pinned) meta.pinned = "true";
    else delete meta.pinned;
    writeFileAtomic(file, serializePage(meta, page.body));
    const loaded = this.load(file);
    return loaded ? this.toPublic(loaded) : null;
  }

  /** The first page whose frontmatter `key` is `value` (e.g. the note a chat wrote). */
  findByMeta(key: string, value: string): string | null {
    return this.all().find((p) => p.meta[key] === value)?.slug ?? null;
  }

  /** Every page, newest first. */
  list(): BrainPage[] {
    return this.all()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => this.toPublic(p));
  }

  /** What Jarvis knows, without the per-chat notes (type task-digest), newest first. */
  overview(): BrainPage[] {
    return this.all()
      .filter((p) => p.type !== "task-digest")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => this.toPublic(p));
  }

  /** Pages kept for good, newest first. */
  pinned(): BrainPage[] {
    return this.all()
      .filter((p) => p.meta.pinned === "true")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => this.toPublic(p));
  }

  /**
   * Forget what one conversation wrote: its task digests, unless pinned. Returns the slugs removed.
   */
  forgetTask(taskId: string): string[] {
    const gone = this.all().filter((p) => p.meta.task === taskId && p.meta.pinned !== "true");
    for (const p of gone) this.remove(p.slug);
    return gone.map((p) => p.slug);
  }

  backlinks(slugInput: string): string[] {
    const slug = normalizeSlug(slugInput);
    return this.all()
      .filter((p) => p.slug !== slug && p.links.includes(slug))
      .map((p) => p.slug)
      .sort();
  }

  /** AND keyword search (all terms must appear), ranked. */
  search(query: string, limit = BRAIN_SEARCH_DEFAULT_LIMIT): BrainPage[] {
    return this.rank(query, true, limit).map((p) => this.toPublic(p));
  }

  /** OR-ranked pages for context injection (any term may match). */
  related(text: string, limit: number): Array<{ page: BrainPage; body: string }> {
    return this.rank(text, false, limit).map((p) => ({ page: this.toPublic(p), body: p.body }));
  }

  /** Ranked matches with their scores, so another section's hits can be merged in order. */
  scored(text: string, requireAll: boolean, limit: number): Array<{ page: BrainPage; body: string; score: number }> {
    const terms = [...new Set(tokenize(text))];
    return this.all()
      .map((p) => ({ p, s: scorePage(p, terms, requireAll) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || b.p.updatedAt.localeCompare(a.p.updatedAt))
      .slice(0, limit)
      .map((x) => ({ page: this.toPublic(x.p), body: x.p.body, score: x.s }));
  }

  private rank(text: string, requireAll: boolean, limit: number): CachedPage[] {
    const terms = [...new Set(tokenize(text))];
    return this.all()
      .map((p) => ({ p, s: scorePage(p, terms, requireAll) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || b.p.updatedAt.localeCompare(a.p.updatedAt))
      .slice(0, limit)
      .map((x) => x.p);
  }
}
