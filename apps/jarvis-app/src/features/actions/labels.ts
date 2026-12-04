import type { Action } from "@superskill/protocol";

export const actionKindLabel: Record<Action["kind"], string> = {
  "open-app": "App",
  "open-url": "Link",
  "open-path": "File",
  task: "Task",
  media: "Media",
};
