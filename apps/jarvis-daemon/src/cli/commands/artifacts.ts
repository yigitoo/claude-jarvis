import { TableContentSchema, type Artifact } from "@superskill/protocol";
import { ArtifactStore } from "../../artifacts/artifact-store.js";
import { requireArg, table, UsageError, type CommandHandler } from "../io.js";
import { ago } from "./tasks.js";

export const ARTIFACTS_USAGE = "usage: jarvis artifacts [list] [--limit N] | show <id>";

const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

export function parseArtifactListArgs(args: readonly string[]): { limit: number } {
  if (args.length === 0) return { limit: 20 };
  const n = Number(args[1]);
  if (args[0] !== "--limit" || args.length !== 2 || !Number.isInteger(n) || n < 1 || n > 200) throw new UsageError(ARTIFACTS_USAGE);
  return { limit: n };
}

/**
 * What `show` prints: markdown as text, a table as a table, and for HTML or a chart the file,
 * which is better seen in the app (HTML runs there in a sandbox, not in your browser).
 */
export function describeArtifact(a: Artifact, content: unknown, file: string): string[] {
  const head = [a.title, `${a.kind} · v${a.version} · ${a.id}${a.pinned ? " · pinned" : ""}`, ""];
  if (a.kind === "markdown" && typeof content === "string") return [...head, ...content.split("\n")];
  if (a.kind === "table") {
    const t = TableContentSchema.safeParse(content);
    if (t.success) return [...head, ...table([t.data.columns, ...t.data.rows.map((r) => r.map((c) => (c === null ? "" : String(c))))])];
  }
  return [...head, `Open it in the app to see it. File: ${file}`];
}

/** `jarvis artifacts`: what agents made (reports, tables, charts, pages), read from this computer. */
export const artifactsCommand: CommandHandler = async (args, { io, config }) => {
  const [first, ...rest] = args;
  const sub = !first || first.startsWith("-") ? "list" : first;
  const store = new ArtifactStore(config.paths.artifactsDir);
  if (sub === "list") {
    const { limit } = parseArtifactListArgs(first === "list" ? rest : args);
    const all = store.list();
    if (all.length === 0) {
      io.out("No artifacts yet. Agents make them when a report, table or chart fits the answer.");
      return 0;
    }
    const now = Date.now();
    const rows = all.slice(0, limit).map((a) => [a.id, a.kind, `v${a.version}`, ago(a.updatedAt, now), clip(a.title, 60) + (a.pinned ? " ★" : "")]);
    table([["ID", "KIND", "VER", "UPDATED", "TITLE"], ...rows]).forEach((l) => io.out(l));
    if (all.length > limit) io.out(`… and ${all.length - limit} more (--limit N)`);
    return 0;
  }
  if (sub !== "show") throw new UsageError(ARTIFACTS_USAGE);
  const id = requireArg(args, 1, ARTIFACTS_USAGE);
  let a: Artifact | null = null;
  try {
    a = store.meta(id);
  } catch {
    a = null;
  }
  if (!a) {
    io.err(`No artifact "${id}". See: jarvis artifacts`);
    return 1;
  }
  describeArtifact(a, a.kind === "markdown" || a.kind === "table" ? store.content(a) : null, store.versionPath(a)).forEach((l) => io.out(l));
  return 0;
};
