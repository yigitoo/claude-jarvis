import type { Hono } from "hono";
import { IdSchema, LibraryFolderRequestSchema, PatchLibraryFileRequestSchema, UploadLibraryFileRequestSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Bytes for the viewers, like a Hub file's: never cached, never sniffed, never run. */
const bytesResponse = (bytes: Buffer): Response =>
  new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
  });

/** Each user's Library. Every call is scoped to the device's user: another user's id answers 404. */
export function registerLibrary(app: Hono<AppEnv>, d: HttpDeps): void {
  const me = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;

  const list = routeOf("libraryList");
  app.on(list.method, list.path, (c) => c.json(d.library.list(me(c))));

  const upload = routeOf("uploadLibraryFile");
  app.on(upload.method, upload.path, async (c) => c.json(d.library.upload(await jsonBody(c, UploadLibraryFileRequestSchema), me(c)), 201));

  // Folder routes before /v1/library/:id, which would take "folders" for an id.
  const newFolder = routeOf("createLibraryFolder");
  app.on(newFolder.method, newFolder.path, async (c) => c.json(d.library.createFolder((await jsonBody(c, LibraryFolderRequestSchema)).name, me(c)), 201));

  const renameFolder = routeOf("patchLibraryFolder");
  app.on(renameFolder.method, renameFolder.path, async (c) => c.json(d.library.renameFolder(param(c, "id", IdSchema), (await jsonBody(c, LibraryFolderRequestSchema)).name, me(c))));

  const delFolder = routeOf("deleteLibraryFolder");
  app.on(delFolder.method, delFolder.path, (c) => {
    d.library.deleteFolder(param(c, "id", IdSchema), me(c));
    return c.body(null, 204);
  });

  const get = routeOf("libraryFile");
  app.on(get.method, get.path, (c) => c.json(d.library.get(param(c, "id", IdSchema), me(c))));

  const raw = routeOf("libraryFileRaw");
  app.on(raw.method, raw.path, (c) => bytesResponse(d.library.raw(param(c, "id", IdSchema), me(c)).bytes));

  const thumb = routeOf("libraryFileThumb");
  app.on(thumb.method, thumb.path, (c) => bytesResponse(d.library.thumb(param(c, "id", IdSchema), me(c))));

  const patch = routeOf("patchLibraryFile");
  app.on(patch.method, patch.path, async (c) => c.json(d.library.patch(param(c, "id", IdSchema), await jsonBody(c, PatchLibraryFileRequestSchema), me(c))));

  const del = routeOf("deleteLibraryFile");
  app.on(del.method, del.path, (c) => {
    d.library.delete(param(c, "id", IdSchema), me(c));
    return c.body(null, 204);
  });
}
