import type { Hono } from "hono";
import { z } from "zod";
import { ARTIFACT_HTML_CSP, IdSchema, PatchArtifactRequestSchema } from "@superskill/protocol";
import { notFound } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

const ListQuerySchema = z.object({
  taskId: IdSchema.optional(),
  pinned: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

export function registerArtifacts(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listArtifacts");
  app.on(list.method, list.path, (c) => c.json(d.artifacts.list(query(c, ListQuerySchema), c.get("device").userId)));

  const get = routeOf("getArtifact");
  app.on(get.method, get.path, (c) => {
    const id = param(c, "id", IdSchema);
    const a = d.artifacts.get(id, c.get("device").userId);
    if (!a) throw notFound(`Artifact ${id}`);
    return c.json(a);
  });

  // Bearer-authenticated like every route: the app fetches the HTML and renders it via
  // <iframe sandbox="allow-scripts" srcdoc>. The CSP below blocks all network access.
  const view = routeOf("viewArtifact");
  app.on(view.method, view.path, (c) => {
    const id = param(c, "id", IdSchema);
    const html = d.artifacts.html(id, c.get("device").userId);
    if (html === null) throw notFound(`HTML artifact ${id}`);
    c.header("Content-Security-Policy", ARTIFACT_HTML_CSP);
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", "no-store");
    return c.body(html);
  });

  const patch = routeOf("patchArtifact");
  app.on(patch.method, patch.path, async (c) => {
    const id = param(c, "id", IdSchema);
    const body = await jsonBody(c, PatchArtifactRequestSchema);
    const current = d.artifacts.get(id, c.get("device").userId);
    if (!current) throw notFound(`Artifact ${id}`);
    const updated = body.pinned === undefined ? current.artifact : d.artifacts.setPinned(id, body.pinned, c.get("device").userId);
    if (!updated) throw notFound(`Artifact ${id}`);
    return c.json(updated);
  });

  const del = routeOf("deleteArtifact");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    if (!d.artifacts.delete(id, c.get("device").userId)) throw notFound(`Artifact ${id}`);
    d.hub.forgetRef("artifact", id);
    return c.body(null, 204);
  });
}
