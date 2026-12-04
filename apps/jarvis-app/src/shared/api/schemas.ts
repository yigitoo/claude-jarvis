/**
 * Response/request shapes the protocol documents only in comments. Built from protocol
 * schemas so nothing is redeclared; see README "Protocol gaps" (candidates to move into
 * @superskill/protocol).
 */
import { z } from "zod";
import { ArtifactSchema, BrainPageSchema, GestureBindingSchema } from "@superskill/protocol";

/** GET /v1/brain/pages/:slug */
export const BrainPageDetailSchema = z.object({
  page: BrainPageSchema,
  markdown: z.string(),
  backlinks: z.array(z.string()),
});
export type BrainPageDetail = z.infer<typeof BrainPageDetailSchema>;

/** Content of a `table` artifact. */
export const TableContentSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
});
export type TableContent = z.infer<typeof TableContentSchema>;
export type TableCell = TableContent["rows"][number][number];

/** PATCH /v1/artifacts/:id */
export const PatchArtifactRequestSchema = ArtifactSchema.pick({ pinned: true }).partial();
export type PatchArtifactRequest = z.infer<typeof PatchArtifactRequestSchema>;

/** GET / PUT /v1/gestures */
export const GestureBindingsSchema = z.array(GestureBindingSchema);
