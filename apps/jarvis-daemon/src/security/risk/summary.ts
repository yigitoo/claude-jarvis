import { SUMMARY_MAX_CHARS, TOOL_DETAIL_MAX_CHARS } from "../../constants.js";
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
  "mcp__claude-in-chrome__navigate": (_i, str) => `Open in Chrome: ${str("url")}`,
  "mcp__claude-in-chrome__tabs_create_mcp": () => "Open a new Chrome tab",
  "mcp__claude-in-chrome__computer": (_i, str) => (str("action") === "type" ? `Type in Chrome: ${str("text")}` : str("action") === "key" ? `Press ${str("text")} in Chrome` : `Chrome: ${str("action").replace(/_/g, " ") || "act"} on the page`),
  "mcp__claude-in-chrome__form_input": (i) => `Fill a form field in Chrome${typeof i.value === "string" ? `: ${i.value}` : ""}`,
  "mcp__claude-in-chrome__javascript_tool": (_i, str) => `Run script in a Chrome page: ${str("text")}`,
  "mcp__claude-in-chrome__file_upload": () => "Upload a file to a Chrome page",
  "mcp__claude-in-chrome__get_page_text": () => "Read the page in Chrome",
  "mcp__claude-in-chrome__read_page": () => "Read the page in Chrome",
  mcp__jarvis__send_email: (i, str) => {
    const to = Array.isArray(i.to) ? (i.to as unknown[]).filter((x) => typeof x === "string").join(", ") : "";
    return `${str("send_at") ? "Schedule email" : "Email"}${str("from") ? ` from ${str("from")}` : ""} to ${to}: ${str("subject")}`;
  },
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

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text);

/**
 * The open-a-step view of a tool call, redacted: `title` says what it is for in words (Bash's and
 * Task's own description), `detail` is the full command, path, pattern or input it ran with.
 */
export function describeTool(tool: string, input: ToolInput, workspace: string): { title?: string; detail?: string } {
  const str = (k: string): string => (typeof input[k] === "string" ? (input[k] as string) : "");
  const fp = filePathOf(input);
  const title = str("description").trim() || undefined;
  let detail: string;
  if (str("command")) detail = str("command");
  else if (fp) detail = displayPath(workspace, fp);
  else if (str("pattern")) detail = str("pattern") + (str("path") ? `  in ${str("path")}` : "");
  else if (str("url")) detail = str("url");
  else if (str("query")) detail = str("query");
  else if (str("prompt")) detail = str("prompt");
  else {
    const json = JSON.stringify(input, null, 2);
    detail = json === "{}" ? "" : json;
  }
  return {
    ...(title ? { title: oneLine(redactString(title), SUMMARY_MAX_CHARS) } : {}),
    ...(detail ? { detail: clip(redactString(detail), TOOL_DETAIL_MAX_CHARS) } : {}),
  };
}
