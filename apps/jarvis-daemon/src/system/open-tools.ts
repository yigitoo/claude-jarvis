import { execFile } from "node:child_process";
import { z } from "zod";
import { defineTool, type JarvisTool } from "../mcp/tool-def.js";

export const OPEN_TOOL_NAME = "open_on_computer";

/** An app name as the OS knows it ("WhatsApp", "Google Chrome"): no paths, no flags. */
const APP_RE = /^[\p{L}\p{N}][\p{L}\p{N} .&'+_-]{0,79}$/u;

export type Opener = (argv: readonly string[]) => Promise<void>;

const runOpen: Opener = (argv) =>
  new Promise((resolve, reject) => {
    execFile(argv[0]!, argv.slice(1), { timeout: 15_000 }, (err, _out, stderr) => (err ? reject(new Error((stderr || err.message).trim().slice(0, 300))) : resolve()));
  });

/** The command that opens an app or a web page on this computer, or an error message. */
export function openArgv(platform: NodeJS.Platform, a: { app?: string; url?: string }): string[] | string {
  if (!a.app && !a.url) return "Give app or url.";
  if (a.url && !/^https?:\/\/[^\s]+$/i.test(a.url)) return "url must be an http(s) address.";
  if (a.app && !APP_RE.test(a.app)) return "app must be an application name, like WhatsApp or Google Chrome.";
  if (platform === "darwin") return a.app ? ["open", "-a", a.app, ...(a.url ? [a.url] : [])] : ["open", a.url!];
  if (a.url && !a.app) return platform === "win32" ? ["cmd", "/c", "start", "", a.url] : ["xdg-open", a.url];
  return "Opening apps by name works on a Mac only; pass a url.";
}

/**
 * Opens an app or a page on the computer Jarvis runs on (the user's Mac), even when the agent's
 * own shell runs on a server: the screen is here, the work can be there.
 */
export function openTools(platform: NodeJS.Platform = process.platform, open: Opener = runOpen): JarvisTool[] {
  return [
    defineTool({
      name: OPEN_TOOL_NAME,
      description:
        "Open an application or a web page on the user's own computer, where they see it (their Mac). Use this for 'open WhatsApp', 'open YouTube', 'open the calendar' instead of a shell `open` command: your shell may run on a server with no screen. Pass app (its name, e.g. 'WhatsApp') and/or url (https).",
      shape: {
        app: z.string().min(1).max(80).optional(),
        url: z.string().min(1).max(2000).optional(),
      },
      handler: async (a) => {
        const argv = openArgv(platform, a);
        if (typeof argv === "string") return { text: argv, isError: true };
        try {
          await open(argv);
          return { text: `Opened ${a.app ?? a.url} on this computer.` };
        } catch (e) {
          return { text: `Couldn't open it: ${(e as Error).message}`, isError: true };
        }
      },
    }),
  ];
}
