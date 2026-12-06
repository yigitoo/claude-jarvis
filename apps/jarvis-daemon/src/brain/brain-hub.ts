import { existsSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import type { BrainPage, BrainPageDetail } from "@superskill/protocol";
import { LEGACY_OWNER } from "../db/database.js";
import { BRAIN_SEARCH_DEFAULT_LIMIT } from "../constants.js";
import { systemClock, type Clock } from "../util/clock.js";
import { ensureDir } from "../util/fs.js";
import { BrainStore, type PutPageInput } from "./brain-store.js";
import { normalizeSlug } from "./slug.js";

/** What a task, route or tool sees of memory: one person's pages plus the shared team section. */
export type Brain = Pick<
  BrainStore,
  "count" | "titlesUnder" | "exists" | "get" | "put" | "remove" | "archive" | "setPinned" | "findByMeta" | "list" | "overview" | "pinned" | "forgetTask" | "backlinks" | "search" | "related"
>;

/** Slugs under this prefix are the team section, which every user reads and writes. */
export const TEAM_PREFIX = "team/";
const USERS_DIR = "users";
const TEAM_DIR = "team";

const newestFirst = (a: BrainPage, b: BrainPage) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * One user's view: their own pages under their plain slugs, and the team section's under
 * `team/...`. A slug decides where a page lives, so `team/decisions/x` is shared and
 * `decisions/x` is personal.
 */
/** Told when someone writes a team page, so the others can be notified. */
export type TeamWriteListener = (page: BrainPage, by: string) => void;

export class BrainView implements Brain {
  constructor(
    readonly personal: BrainStore,
    readonly team: BrainStore,
    /** Whose view this is (who a team write is from). */
    readonly userId: string = "",
    private readonly onTeamWrite: TeamWriteListener = () => undefined,
  ) {}

  /** The store a slug lives in and its slug there. Throws InvalidSlugError like the store would. */
  private route(slugInput: string): { store: BrainStore; slug: string; team: boolean } {
    const slug = normalizeSlug(slugInput);
    if (slug === "team") return { store: this.personal, slug, team: false };
    return slug.startsWith(TEAM_PREFIX) ? { store: this.team, slug: slug.slice(TEAM_PREFIX.length), team: true } : { store: this.personal, slug, team: false };
  }

  private teamPage(p: BrainPage): BrainPage {
    return { ...p, slug: TEAM_PREFIX + p.slug };
  }

  private both(fn: (s: BrainStore) => BrainPage[]): BrainPage[] {
    return [...fn(this.personal), ...fn(this.team).map((p) => this.teamPage(p))].sort(newestFirst);
  }

  count(): number {
    return this.personal.count() + this.team.count();
  }

  titlesUnder(prefix: string): string[] {
    return [...this.personal.titlesUnder(prefix), ...this.team.titlesUnder(prefix)];
  }

  exists(slug: string): boolean {
    const r = this.route(slug);
    return r.store.exists(r.slug);
  }

  get(slug: string): BrainPageDetail | null {
    const r = this.route(slug);
    const d = r.store.get(r.slug);
    if (!d) return null;
    return { ...d, page: r.team ? this.teamPage(d.page) : d.page, backlinks: this.backlinks(slug) };
  }

  put(slug: string, input: PutPageInput): BrainPage {
    const r = this.route(slug);
    const p = r.store.put(r.slug, input);
    if (!r.team) return p;
    const shared = this.teamPage(p);
    this.onTeamWrite(shared, this.userId);
    return shared;
  }

  remove(slug: string): boolean {
    const r = this.route(slug);
    return r.store.remove(r.slug);
  }

  archive(slug: string): boolean {
    const r = this.route(slug);
    return r.store.archive(r.slug);
  }

  setPinned(slug: string, pinned: boolean): BrainPage | null {
    const r = this.route(slug);
    const p = r.store.setPinned(r.slug, pinned);
    return p && r.team ? this.teamPage(p) : p;
  }

  findByMeta(key: string, value: string): string | null {
    const own = this.personal.findByMeta(key, value);
    if (own) return own;
    const t = this.team.findByMeta(key, value);
    return t ? TEAM_PREFIX + t : null;
  }

  list(): BrainPage[] {
    return this.both((s) => s.list());
  }

  overview(): BrainPage[] {
    return this.both((s) => s.overview());
  }

  pinned(): BrainPage[] {
    return this.both((s) => s.pinned());
  }

  /** Chat notes are only ever personal; a team page that names the chat stays. */
  forgetTask(taskId: string): string[] {
    return this.personal.forgetTask(taskId);
  }

  /** Links are written as the reader sees slugs, so both sections are searched for the same target. */
  backlinks(slug: string): string[] {
    const target = normalizeSlug(slug);
    const own = this.personal.backlinks(target);
    const shared = this.team.backlinks(target).map((s) => TEAM_PREFIX + s);
    return [...own, ...shared].filter((s) => s !== target).sort();
  }

  search(query: string, limit = BRAIN_SEARCH_DEFAULT_LIMIT): BrainPage[] {
    return this.merged(query, true, limit).map((x) => x.page);
  }

  related(text: string, limit: number): Array<{ page: BrainPage; body: string }> {
    return this.merged(text, false, limit).map(({ page, body }) => ({ page, body }));
  }

  private merged(text: string, requireAll: boolean, limit: number) {
    const own = this.personal.scored(text, requireAll, limit);
    const shared = this.team.scored(text, requireAll, limit).map((x) => ({ ...x, page: this.teamPage(x.page) }));
    return [...own, ...shared].sort((a, b) => b.score - a.score || newestFirst(a.page, b.page)).slice(0, limit);
  }
}

/**
 * The brain on a shared hub: ~/.jarvis/brain/users/<id>/ for each person and ~/.jarvis/brain/team/
 * for both. A brain from before users (pages straight under brain/) moves into the first user's
 * folder the first time it is opened; files are moved, never deleted.
 */
export class BrainHub {
  private readonly views = new Map<string, BrainView>();
  private readonly teamListeners = new Set<TeamWriteListener>();
  readonly team: BrainStore;

  constructor(
    readonly dir: string,
    private readonly clock: Clock = systemClock,
  ) {
    moveLegacyBrain(dir);
    this.team = new BrainStore(join(dir, TEAM_DIR), clock);
  }

  for(userId: string): BrainView {
    let v = this.views.get(userId);
    if (!v) {
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(userId)) throw new Error(`Invalid user id: ${userId}`);
      v = new BrainView(new BrainStore(join(this.dir, USERS_DIR, userId), this.clock), this.team, userId, (page, by) => {
        for (const fn of this.teamListeners) fn(page, by);
      });
      this.views.set(userId, v);
    }
    return v;
  }

  /** Called after any user writes a team page (from a task, a tool or the app). */
  onTeamWrite(fn: TeamWriteListener): () => void {
    this.teamListeners.add(fn);
    return () => this.teamListeners.delete(fn);
  }

  /** Every user folder on disk plus the given ones (users with no pages yet). */
  users(known: readonly string[] = []): string[] {
    const onDisk = existsSync(join(this.dir, USERS_DIR)) ? readdirSync(join(this.dir, USERS_DIR), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
    return [...new Set([...known, ...onDisk])];
  }

  /** Pages on the hub in all, for the health check. */
  count(known: readonly string[] = []): number {
    return this.team.count() + this.users(known).reduce((n, u) => n + this.for(u).personal.count(), 0);
  }
}

/** Moves everything straight under brain/ (except users/ and team/) into brain/users/<first user>/. */
export function moveLegacyBrain(dir: string): number {
  if (!existsSync(dir)) return 0;
  const legacy = readdirSync(dir).filter((n) => n !== USERS_DIR && n !== TEAM_DIR && n !== ".DS_Store");
  if (!legacy.length) return 0;
  const to = join(dir, USERS_DIR, LEGACY_OWNER);
  ensureDir(to);
  for (const name of legacy) {
    const dest = join(to, name);
    // A name already there (a half-finished earlier move) keeps both: the newcomer gets a suffix.
    renameSync(join(dir, name), existsSync(dest) ? `${dest}.moved-${Date.now()}` : dest);
  }
  return legacy.length;
}
