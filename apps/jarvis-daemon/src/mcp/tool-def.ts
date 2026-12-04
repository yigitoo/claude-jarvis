import { z } from "zod";
import { errorMessage } from "../errors.js";

/** Who is calling a Jarvis tool: a task run inside the daemon, or an external agent via `jarvis mcp`. */
export interface ToolContext {
  taskId: string | null;
  workspaceId: string | null;
}

export interface ToolOutput {
  text: string;
  isError?: boolean;
}

/**
 * Transport-neutral tool definition, served both by the stdio MCP server
 * (`jarvis mcp`) and by the in-process SDK MCP server attached to Claude tasks.
 */
export interface JarvisTool {
  name: string;
  description: string;
  shape: z.ZodRawShape;
  run(args: unknown, ctx: ToolContext): Promise<ToolOutput>;
}

export function defineTool<S extends z.ZodRawShape>(def: {
  name: string;
  description: string;
  shape: S;
  handler: (args: z.infer<z.ZodObject<S>>, ctx: ToolContext) => Promise<ToolOutput> | ToolOutput;
}): JarvisTool {
  const schema = z.object(def.shape);
  return {
    name: def.name,
    description: def.description,
    shape: def.shape,
    async run(args, ctx) {
      const parsed = schema.safeParse(args);
      if (!parsed.success) return { text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}`, isError: true };
      try {
        return await def.handler(parsed.data, ctx);
      } catch (err) {
        return { text: errorMessage(err), isError: true };
      }
    },
  };
}

export function toCallToolResult(out: ToolOutput): { content: Array<{ type: "text"; text: string }>; isError?: boolean } {
  return { content: [{ type: "text", text: out.text }], ...(out.isError ? { isError: true } : {}) };
}
