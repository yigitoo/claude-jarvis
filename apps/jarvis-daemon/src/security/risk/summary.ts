import { SUMMARY_MAX_CHARS } from "../../constants.js";
import { oneLine } from "../../util/text.js";
import { redactString } from "../redact.js";
import { displayPath, filePathOf } from "./paths.js";
import type { ToolInput } from "./types.js";

type Summarizer = (input: ToolInput, str: (k: string) => string, file: string) => string;

const SUMMARIZERS: Record<string, Summarizer> = {
  Bash: (_i, str) => `Run: ${str("command")}`,
  Edit: (_i, _s, file) => `Edit ${file}`,
  MultiEdit: (_i, _s, file) => `Edit ${file}`,
  Write: (_i, _s, file) => `Write ${file}`,
  NotebookEdit: (_i, _s, file) => `Edit notebook ${file}`,
  Read: (_i, _s, file) => `Read ${file}`,
  Grep: (_i, str) => `Search code for "${str("pattern")}"`,
  Glob: (_i, str) => `Find files ${str("pattern")}`,
  WebFetch: (_i, str) => `Fetch ${str("url")}`,
  WebSearch: (_i, str) => `Web search: ${str("query")}`,
  Task: (_i, str) => `Delegate: ${str("description") || str("prompt")}`,
  Agent: (_i, str) => `Delegate: ${str("description") || str("prompt")}`,
  Skill: (_i, str) => `Use skill ${str("skill") || str("command")}`,
};

/** One redacted human line describing a tool call, e.g. "Run: npm test". */
export function summarizeTool(tool: string, input: ToolInput, workspace: string): string {
  const fp = filePathOf(input);
  const file = fp ? displayPath(workspace, fp) : "file";
  const str = (k: string): string => (typeof input[k] === "string" ? (input[k] as string) : "");
  const fn = SUMMARIZERS[tool];
  const text = fn ? fn(input, str, file) : fp ? `${tool} ${file}` : tool;
  return oneLine(redactString(text), SUMMARY_MAX_CHARS);
}
