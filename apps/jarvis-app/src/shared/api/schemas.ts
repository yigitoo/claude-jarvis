/**
 * Shapes the protocol documents only in comments (table artifact content, the gestures list).
 * Built from protocol schemas where possible; see README "Protocol gaps".
 */
import { z } from "zod";
import { GestureBindingSchema } from "@superskill/protocol";

/** Content of a `table` artifact. */
export const TableContentSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
});
export type TableContent = z.infer<typeof TableContentSchema>;
export type TableCell = TableContent["rows"][number][number];

/** GET / PUT /v1/gestures */
export const GestureBindingsSchema = z.array(GestureBindingSchema);
