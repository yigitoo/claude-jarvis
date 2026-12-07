import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { pickEncoding, registerStatic } from "../src/http/static.js";
import type { AppEnv } from "../src/http/types.js";
import { tmpDir } from "./helpers.js";

const BIG_JS = "export const x = " + JSON.stringify("jarvis ".repeat(2000)) + ";\n";
const HTML = "<!doctype html><html><head><title>Jarvis</title></head><body>" + "<div>jarvis</div>".repeat(200) + "</body></html>";

function app(): Hono<AppEnv> {
  const { dir } = tmpDir();
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), HTML);
  writeFileSync(join(dir, "assets", "index-abc.js"), BIG_JS);
  writeFileSync(join(dir, "assets", "tiny.js"), "export {};\n");
  writeFileSync(join(dir, "logo.png"), Buffer.alloc(4096, 7));
  const a = new Hono<AppEnv>();
  registerStatic(a, dir);
  return a;
}

const get = (a: Hono<AppEnv>, path: string, enc?: string) => a.request(path, { headers: enc === undefined ? {} : { "accept-encoding": enc } });

describe("pickEncoding", () => {
  it("prefers br, then gzip, else none", () => {
    expect(pickEncoding("gzip, deflate, br")).toBe("br");
    expect(pickEncoding("gzip")).toBe("gzip");
    expect(pickEncoding("br;q=0, gzip")).toBe("gzip");
    expect(pickEncoding("identity")).toBeNull();
    expect(pickEncoding(undefined)).toBeNull();
  });
});

describe("static compression", () => {
  it("sends a hashed asset as brotli, still immutable, with Vary", async () => {
    const res = await get(app(), "/assets/index-abc.js", "gzip, br");
    expect(res.headers.get("content-encoding")).toBe("br");
    expect(res.headers.get("vary")).toBe("Accept-Encoding");
    expect(res.headers.get("cache-control")).toContain("immutable");
    const body = Buffer.from(await res.arrayBuffer());
    expect(body.length).toBeLessThan(BIG_JS.length / 5);
    expect(brotliDecompressSync(body).toString()).toBe(BIG_JS);
  });

  it("falls back to gzip", async () => {
    const res = await get(app(), "/assets/index-abc.js", "gzip");
    expect(res.headers.get("content-encoding")).toBe("gzip");
    expect(gunzipSync(Buffer.from(await res.arrayBuffer())).toString()).toBe(BIG_JS);
  });

  it("sends plain bytes when the client accepts no encoding", async () => {
    const res = await get(app(), "/assets/index-abc.js");
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(res.headers.get("vary")).toBe("Accept-Encoding");
    expect(await res.text()).toBe(BIG_JS);
  });

  it("does not recompress images", async () => {
    const res = await get(app(), "/logo.png", "br");
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(Buffer.from(await res.arrayBuffer()).length).toBe(4096);
  });

  it("compresses index.html (and the SPA fallback) but keeps no-cache", async () => {
    for (const path of ["/index.html", "/settings/agents"]) {
      const res = await get(app(), path, "br");
      expect(res.headers.get("content-encoding")).toBe("br");
      expect(res.headers.get("cache-control")).toBe("no-cache");
      expect(brotliDecompressSync(Buffer.from(await res.arrayBuffer())).toString()).toBe(HTML);
    }
  });

  it("sends files under 1 KB plain", async () => {
    const res = await get(app(), "/assets/tiny.js", "br");
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(await res.text()).toBe("export {};\n");
  });

  it("never serves an old compressed body for a rebuilt file, even with the same mtime", async () => {
    const { dir } = tmpDir();
    const fixed = new Date("2026-01-01T00:00:00Z");
    writeFileSync(join(dir, "index.html"), HTML);
    utimesSync(join(dir, "index.html"), fixed, fixed);
    const a = new Hono<AppEnv>();
    registerStatic(a, dir);
    await get(a, "/index.html", "br");
    const rebuilt = HTML.replace("Jarvis", "Jarvis v2");
    writeFileSync(join(dir, "index.html"), rebuilt);
    utimesSync(join(dir, "index.html"), fixed, fixed);
    const res = await get(a, "/index.html", "br");
    expect(brotliDecompressSync(Buffer.from(await res.arrayBuffer())).toString()).toBe(rebuilt);
  });
});
