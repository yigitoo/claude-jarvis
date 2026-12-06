import type { Hono } from "hono";
import { z } from "zod";
import { BrainPageSchema, PatchBrainPageRequestSchema } from "@superskill/protocol";
import { BRAIN_SEARCH_DEFAULT_LIMIT, BRAIN_SEARCH_MAX_LIMIT } from "../../constants.js";
import { ServiceError, ProblemCode, notFound } from "../../errors.js";
import { InvalidSlugError } from "../../brain/slug.js";
import { TEAM_PREFIX } from "../../brain/brain-hub.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const SearchQuerySchema = z.object({
  q: z.string().min(1).max(500),
  limit: z.coerce.number().int().min(1).max(BRAIN_SEARCH_MAX_LIMIT).default(BRAIN_SEARCH_DEFAULT_LIMIT),
});

export function registerBrain(app: Hono<AppEnv>, d: HttpDeps): void {
  // Your own pages plus the team section; never the other person's.
  const mine = (c: { get: (k: "device") => { userId: string } }) => d.brain.for(c.get("device").userId);
  // A team page changed for everyone; a personal one only for its owner's devices.
  const brainChanged = (c: { get: (k: "device") => { userId: string } }, slug: string) => d.changed(slug.startsWith(TEAM_PREFIX) ? null : c.get("device").userId, "brain", slug);
  const search = routeOf("brainSearch");
  app.on(search.method, search.path, (c) => {
    const q = query(c, SearchQuerySchema);
    return c.json(mine(c).search(q.q, q.limit));
  });

  const page = routeOf("brainPage");
  app.on(page.method, page.path, (c) => {
    const slug = param(c, "slug", BrainPageSchema.shape.slug);
    try {
      const full = mine(c).get(slug); // Hono already decoded it: a second decode throws on a bare "%"
      if (!full) throw notFound(`Brain page ${slug}`);
      return c.json(full);
    } catch (err) {
      if (err instanceof InvalidSlugError) throw new ServiceError(422, ProblemCode.validation, "Invalid slug", err.message);
      throw err;
    }
  });

  const slugOf = (raw: string): string => {
    try {
      return decodeURIComponent(raw);
    } catch {
      throw new ServiceError(422, ProblemCode.validation, "Invalid slug");
    }
  };
  const guard = <T>(fn: () => T): T => {
    try {
      return fn();
    } catch (err) {
      if (err instanceof InvalidSlugError) throw new ServiceError(422, ProblemCode.validation, "Invalid slug", err.message);
      throw err;
    }
  };

  const pages = routeOf("brainPages");
  app.on(pages.method, pages.path, (c) => c.json(mine(c).overview()));

  const pinned = routeOf("brainPinned");
  app.on(pinned.method, pinned.path, (c) => c.json(mine(c).pinned()));

  const patch = routeOf("patchBrainPage");
  app.on(patch.method, patch.path, async (c) => {
    const slug = slugOf(param(c, "slug", BrainPageSchema.shape.slug));
    const body = await jsonBody(c, PatchBrainPageRequestSchema);
    const page = guard(() => mine(c).setPinned(slug, body.pinned));
    if (!page) throw notFound(`Brain page ${slug}`);
    brainChanged(c, slug);
    return c.json(page);
  });

  const del = routeOf("deleteBrainPage");
  app.on(del.method, del.path, (c) => {
    const slug = slugOf(param(c, "slug", BrainPageSchema.shape.slug));
    if (!guard(() => mine(c).remove(slug))) throw notFound(`Brain page ${slug}`);
    // A team page is one page for everyone; a personal one only matches its owner's share.
    d.hub.forgetRef("doc", slug, slug.startsWith("team/") ? undefined : c.get("device").userId);
    brainChanged(c, slug);
    return c.json({ ok: true as const });
  });
}
