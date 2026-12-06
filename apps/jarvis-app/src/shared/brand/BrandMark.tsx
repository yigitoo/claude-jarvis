import type { AgentId } from "@superskill/protocol";
import { cx } from "../lib/cx";
import claudeCode from "./claudecode-color.svg?raw";
import codex from "./codex-color.svg?raw";
import gemini from "./geminicli-color.svg?raw";
import opencode from "./opencode.svg?raw";
import github from "./github.svg?raw";

/** Bundled, static marks (see README.md): inlined so the monochrome ones take the text color. */
const MARKS = { "claude-code": claudeCode, codex, gemini, opencode, github } as const;
export type Brand = keyof typeof MARKS;

export const hasBrandMark = (id: string): id is Brand => id in MARKS;

/** A tool's own mark, sized by `className` (default 20px). Decorative: the name is always beside it. */
export function BrandMark({ brand, className }: { brand: Brand | AgentId; className?: string }) {
  return <span aria-hidden="true" className={cx("inline-flex shrink-0 [&>svg]:size-full", className ?? "size-5")} dangerouslySetInnerHTML={{ __html: MARKS[brand] }} />;
}
