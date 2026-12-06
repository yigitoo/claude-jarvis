import { z } from "zod";
import { ArtifactKindSchema, ArtifactSchema, BrainPageSchema, IdSchema } from "@superskill/protocol";
import type { ArtifactService } from "../artifacts/artifact-service.js";
import type { Brain } from "../brain/brain-hub.js";
import { BRAIN_SEARCH_DEFAULT_LIMIT, BRAIN_SEARCH_MAX_LIMIT } from "../constants.js";
import { defineTool, type JarvisTool } from "./tool-def.js";

/** Tool names are a contract with skills/jarvis-mode/SKILL.md and its references/tools.md. */
export const JARVIS_TOOL_NAMES = {
  brainSearch: "brain_search",
  brainGet: "brain_get",
  brainPut: "brain_put",
  brainBacklinks: "brain_backlinks",
  showArtifact: "show_artifact",
} as const;

const json = (v: unknown): { text: string } => ({ text: JSON.stringify(v, null, 2) });

export interface JarvisToolDeps {
  /** One brain, or the brain of the user whose task makes the call (by task id). */
  brain: Brain | ((taskId: string | null) => Brain);
  artifacts: ArtifactService;
}

function brainTools(brainFor: (taskId: string | null) => Brain): JarvisTool[] {
  const slug = BrainPageSchema.shape.slug;
  return [
    defineTool({
      name: JARVIS_TOOL_NAMES.brainSearch,
      description: "Keyword search the Jarvis brain (shared Markdown memory: projects, decisions, people, task digests). Returns ranked pages with excerpts.",
      shape: { query: z.string().min(1).max(500), limit: z.number().int().min(1).max(BRAIN_SEARCH_MAX_LIMIT).optional() },
      handler: ({ query, limit }, ctx) => json(brainFor(ctx.taskId).search(query, limit ?? BRAIN_SEARCH_DEFAULT_LIMIT)),
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainGet,
      description: "Read one brain page (full Markdown + backlinks) by slug, e.g. projects/acme.",
      shape: { slug },
      handler: ({ slug: s }, ctx) => {
        const page = brainFor(ctx.taskId).get(s);
        return page ? json(page) : { text: `No brain page "${s}"`, isError: true };
      },
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainPut,
      description: "Create or replace a brain page. Body is Markdown; link other pages with [[slug]]. Use for decisions, people, project notes.",
      shape: { slug, title: z.string().min(1).max(200).optional(), type: z.string().max(40).optional(), body: z.string().min(1).max(200_000) },
      handler: ({ slug: s, title, type, body }, ctx) => json(brainFor(ctx.taskId).put(s, { title, type, body })),
    }),
    defineTool({
      name: JARVIS_TOOL_NAMES.brainBacklinks,
      description: "List brain pages that link to the given slug.",
      shape: { slug },
      handler: ({ slug: s }, ctx) => json(brainFor(ctx.taskId).backlinks(s)),
    }),
  ];
}

function showArtifactTool(artifacts: ArtifactService): JarvisTool {
  return defineTool({
    name: JARVIS_TOOL_NAMES.showArtifact,
    description:
      "Show a live report on the user's phone/desktop. kind: markdown (string), table ({columns, rows}), chart (Vega-Lite v5 spec with inline data), html (self-contained page; no network). Pass id to update an existing artifact in place (new version). placement 'focus' brings it to the front.",
    shape: {
      title: ArtifactSchema.shape.title,
      kind: ArtifactKindSchema,
      content: z.union([z.string(), z.record(z.unknown())]),
      placement: ArtifactSchema.shape.placement.removeDefault().optional(),
      id: IdSchema.optional(),
    },
    handler: (args, ctx) => {
      const a = artifacts.show({ ...args, taskId: ctx.taskId, workspaceId: ctx.workspaceId });
      return json({ id: a.id, version: a.version, kind: a.kind, title: a.title });
    },
  });
}

/** The full Jarvis tool set (brain + artifacts), shared by `jarvis mcp` and in-process task servers. */
export function jarvisTools(deps: JarvisToolDeps): JarvisTool[] {
  const brain = deps.brain;
  return [...brainTools(typeof brain === "function" ? brain : () => brain), showArtifactTool(deps.artifacts)];
}
