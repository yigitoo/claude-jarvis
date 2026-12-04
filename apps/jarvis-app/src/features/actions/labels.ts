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

/** The first spoken phrase that is not just the action's name, for a row's trailing hint. */
export function distinctPhrase(a: Action): string | undefined {
  return a.phrases.find((p) => p.trim().toLowerCase() !== a.name.trim().toLowerCase());
}
