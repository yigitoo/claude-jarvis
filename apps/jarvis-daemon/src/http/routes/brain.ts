import type { Hono } from "hono";
import { z } from "zod";
import { BrainPageSchema } from "@superskill/protocol";
import { BRAIN_SEARCH_DEFAULT_LIMIT, BRAIN_SEARCH_MAX_LIMIT } from "../../constants.js";
import { ServiceError, ProblemCode, notFound } from "../../errors.js";
import { InvalidSlugError } from "../../brain/slug.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { param, query } from "../validate.js";

const SearchQuerySchema = z.object({
  q: z.string().min(1).max(500),
  limit: z.coerce.number().int().min(1).max(BRAIN_SEARCH_MAX_LIMIT).default(BRAIN_SEARCH_DEFAULT_LIMIT),
});

export function registerBrain(app: Hono<AppEnv>, d: HttpDeps): void {
  const search = routeOf("brainSearch");
  app.on(search.method, search.path, (c) => {
    const q = query(c, SearchQuerySchema);
    return c.json(d.brain.search(q.q, q.limit));
  });

  const page = routeOf("brainPage");
  app.on(page.method, page.path, (c) => {
    const slug = param(c, "slug", BrainPageSchema.shape.slug);
    try {
      const full = d.brain.get(decodeURIComponent(slug));
      if (!full) throw notFound(`Brain page ${slug}`);
      return c.json(full);
    } catch (err) {
      if (err instanceof InvalidSlugError) throw new ServiceError(422, ProblemCode.validation, "Invalid slug", err.message);
      throw err;
    }
  });
}
