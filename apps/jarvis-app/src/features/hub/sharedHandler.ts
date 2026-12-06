import type { JarvisEvent } from "@superskill/protocol";
import { bridgeCall, isHudWindow } from "../../shared/lib/desktopShell";
import { isFresh } from "../../shared/lib/freshness";
import { toast } from "../../shared/toast/toast";
import type { EventHandler } from "../live/types";

type Shared = Extract<JarvisEvent, { type: "shared" }>;

const WHAT: Record<Shared["kind"], string> = {
  brain: "saved to team memory",
  artifact: "shared an artifact",
  file: "shared a file",
  doc: "shared a doc",
};

/** "Efe saved to team memory" (who, what) and the item's title. */
export function sharedText(e: Shared): { title: string; body: string } {
  return { title: `${e.byName ?? e.by} ${WHAT[e.kind]}`, body: e.title };
}

/** Where tapping the notice goes: the memory page, or the Hub for anything else. */
export function sharedHref(e: Shared): string {
  return e.kind === "brain" ? `#/brain/${encodeURIComponent(e.id)}` : "#/hub";
}

/**
 * The other user shared something (the hub sends this only to the others): show it at once, in the
 * app and as a desktop notification. Replays after a reconnect stay quiet.
 */
export const sharedEventHandler: EventHandler = (e) => {
  if (e.type !== "shared" || !isFresh(e.at) || isHudWindow()) return;
  const { title, body } = sharedText(e);
  toast(title, "neutral", { description: body, action: { label: "Open", onClick: () => void (window.location.hash = sharedHref(e).slice(1)) } });
  bridgeCall((b) => b.notify({ title, body }));
};
