import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { BrainHub } from "../../brain/brain-hub.js";
import { LEGACY_OWNER } from "../../db/database.js";
import { requireArg, UsageError, type CommandHandler } from "../io.js";

const USAGE = "usage: jarvis brain search <query> | get <slug> | add <slug> [--title T] [--type T] [--file F] | backlinks <slug>";

/** Local access to the brain (same files the daemon and `jarvis mcp` use), as JARVIS_USER (default: the first user). */
export const brainCommand: CommandHandler = async (args, { io, config }) => {
  const brain = new BrainHub(config.paths.brainDir).for(process.env.JARVIS_USER || LEGACY_OWNER);
  const [sub, ...rest] = args;
  switch (sub) {
    case "search": {
      requireArg(rest, 0, USAGE);
      const hits = brain.search(rest.join(" "));
      if (hits.length === 0) io.out("No matches.");
      hits.forEach((h) => io.out(`${h.slug}  -  ${h.title}\n    ${h.excerpt}`));
      return 0;
    }
    case "get": {
      const page = brain.get(requireArg(rest, 0, USAGE));
      if (!page) throw new Error("No such page");
      io.out(page.markdown);
      if (page.backlinks.length) io.out(`\nBacklinks: ${page.backlinks.join(", ")}`);
      return 0;
    }
    case "add": {
      const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { title: { type: "string" }, type: { type: "string" }, file: { type: "string" } } });
      const body = values.file ? readFileSync(values.file, "utf8") : await io.stdin();
      const page = brain.put(requireArg(positionals, 0, USAGE), { title: values.title, type: values.type, body });
      io.out(`Saved ${page.slug}`);
      return 0;
    }
    case "backlinks":
      brain.backlinks(requireArg(rest, 0, USAGE)).forEach((s) => io.out(s));
      return 0;
    default:
      throw new UsageError(USAGE);
  }
};
