import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { z } from "zod";
import { BrainPageSchema, type BrainPage } from "@superskill/protocol";
import { BRAIN_EXCERPT_CHARS, BRAIN_SEARCH_DEFAULT_LIMIT } from "../constants.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { ensureDir, writeFileAtomic } from "../util/fs.js";
import { oneLine } from "../util/text.js";
import { extractLinks, firstHeading, parsePage, serializePage } from "./markdown.js";
import { scorePage, tokenize } from "./search.js";
import { normalizeSlug } from "./slug.js";

const PAGE_EXT = ".md";

interface CachedPage {
  slug: string;
  mtimeMs: number;
  title: string;
  type?: string;
  updatedAt: string;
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

/** GET /v1/brain/pages/:slug response (shape documented in the protocol comment). */
export const FullPageSchema = z.object({ page: BrainPageSchema, markdown: z.string(), backlinks: z.array(z.string()) });
export type FullPage = z.infer<typeof FullPageSchema>;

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
    return { slug: p.slug, title: p.title, type: p.type, updatedAt: p.updatedAt, excerpt: oneLine(p.body.replace(/^#.*$/m, ""), BRAIN_EXCERPT_CHARS) };
  }

  count(): number {
    return this.all().length;
  }

  exists(slugInput: string): boolean {
    return existsSync(this.fileFor(normalizeSlug(slugInput)));
  }

  get(slugInput: string): FullPage | null {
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
