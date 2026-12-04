import type { IncomingMessage, ServerResponse } from "node:http";
import type { ZodTypeAny } from "zod";

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  body: unknown;
  deviceId: string | null;
}

/** Responses are validated against the protocol schema: the mock can't drift from the contract. */
export function json(ctx: Ctx, schema: ZodTypeAny, data: unknown, status = 200): void {
  const body = schema.parse(data);
  ctx.res.writeHead(status, { "Content-Type": "application/json" });
  ctx.res.end(JSON.stringify(body));
}

export function problem(ctx: Ctx, status: number, title: string, code?: string, detail?: string): void {
  ctx.res.writeHead(status, { "Content-Type": "application/problem+json" });
  ctx.res.end(JSON.stringify({ type: "about:blank", title, status, code, detail }));
}

export function noContent(ctx: Ctx): void {
  ctx.res.writeHead(204);
  ctx.res.end();
}

/** JSON bodies are parsed; anything else (a WAV upload) is returned as the raw Buffer. */
export async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks);
  if (!raw.length) return undefined;
  const type = req.headers["content-type"]?.split(";")[0]?.trim() ?? "application/json";
  return type === "application/json" ? JSON.parse(raw.toString("utf8")) : raw;
}

/** Compiles a protocol route table ("METHOD /path/:param") and its handlers into matchers. */
export function compileRoutes<N extends string, H>(routes: Record<N, string>, handlers: Record<N, H>) {
  return (Object.keys(routes) as N[]).map((name) => {
    const [method, template = ""] = routes[name].split(" ");
    const keys: string[] = [];
    const pattern = new RegExp(`^${template.replace(/:(\w+)/g, (_m, k: string) => (keys.push(k), "([^/]+)"))}$`);
    return { name, method, pattern, keys, handler: handlers[name] };
  });
}
