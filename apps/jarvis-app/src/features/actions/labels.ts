import type { Action } from "@superskill/protocol";
import { AppWindow, FileText, Link2, ListChecks, Music2, type LucideIcon } from "lucide-react";

export const actionKindLabel: Record<Action["kind"], string> = {
  "open-app": "App",
  "open-url": "Link",
  "open-path": "File",
  task: "Task",
  media: "Media",
};

export const actionIcon: Record<Action["kind"], LucideIcon> = {
  "open-app": AppWindow,
  "open-url": Link2,
  "open-path": FileText,
  task: ListChecks,
  media: Music2,
};

/** The main spoken phrase, unless it only repeats the action's name (then no hint at all). */
export function distinctPhrase(a: Action): string | undefined {
  const p = a.phrases[0];
  return p && p.trim().toLowerCase() !== a.name.trim().toLowerCase() ? p : undefined;
}
