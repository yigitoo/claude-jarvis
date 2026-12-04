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
export function json(ctx: Ctx, schema: ZodTypeAny | null, data: unknown, status = 200): void {
  const body = schema ? schema.parse(data) : data;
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

export async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : undefined;
}
