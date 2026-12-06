/**
 * Shared-element navigation with the View Transitions API: the tapped row's title glides into
 * the screen header (and back), while the main pane slides in under it. Names are set only for
 * the duration of one transition, so the sidebar row and the header (both on screen on desktop)
 * never carry the same name at once. Falls back to plain navigation without the API or with
 * reduced motion.
 */
import { flushSync } from "react-dom";
import { isDesktopShell } from "./desktopShell";

const TITLE = "task-title";
/** How long the old frame may stay frozen while the next screen's title mounts. */
const MAX_WAIT_MS = 280;

type Doc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => { finished: Promise<void> } };

/**
 * Phones only. On the desktop layout the sidebar row and the header are both on screen and you
 * switch conversations dozens of times an hour: there the switch is instant, with no animation
 * (a flying title across panes read as fast and jarring).
 */
export function canMorph(): boolean {
  if (typeof document === "undefined" || typeof (document as Doc).startViewTransition !== "function") return false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return !(isDesktopShell() || matchMedia("(min-width: 1024px)").matches);
}

function headerTitle(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-vt-header-title]");
}

function rowTitle(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-vt-row-title="${CSS.escape(id)}"]`);
}

async function waitFor(find: () => HTMLElement | null): Promise<HTMLElement | null> {
  const t0 = performance.now();
  for (;;) {
    const el = find();
    if (el || performance.now() - t0 > MAX_WAIT_MS) return el;
    // Rendering is paused inside the update callback, so requestAnimationFrame would never fire.
    await new Promise((r) => setTimeout(r, 16));
  }
}

function name(el: HTMLElement | null, value: string): void {
  if (el) el.style.viewTransitionName = value;
}

/**
 * Navigate with a morph from `from` (an element on the current screen) to whatever `to()` finds
 * once the next screen has rendered.
 */
function morph(navigate: () => void, from: HTMLElement | null, to: () => HTMLElement | null, direction: "forward" | "back"): void {
  if (!canMorph()) {
    navigate();
    return;
  }
  const root = document.documentElement;
  // Only one element may carry the name in each snapshot.
  for (const el of document.querySelectorAll<HTMLElement>("[data-vt-header-title], [data-vt-row-title]")) el.style.viewTransitionName = "";
  name(from, TITLE);
  root.dataset.vtDirection = direction;
  const vt = (document as Doc).startViewTransition!(async () => {
    flushSync(navigate);
    name(from, "");
    const target = await waitFor(to);
    // Desktop keeps the sidebar row on screen: the header wins, the row stays put.
    name(target, TITLE);
  });
  void vt.finished.finally(() => {
    for (const el of document.querySelectorAll<HTMLElement>("[data-vt-header-title], [data-vt-row-title]")) el.style.viewTransitionName = "";
    delete root.dataset.vtDirection;
  });
}

/** From a task row to its screen: the row's title becomes the header title. */
export function openTask(navigate: () => void, id: string): void {
  morph(navigate, rowTitle(id), headerTitle, "forward");
}

/** Back from a task screen: the header title settles back into its row. */
export function closeTask(navigate: () => void, id: string): void {
  morph(navigate, headerTitle(), () => rowTitle(id), "back");
}
