import { flushSync } from "react-dom";
import { createStore } from "../../shared/lib/createStore";

/** The most artifacts the HUD shows at once; opening another drops the oldest. */
export const STAGE_MAX = 3;

/** Artifacts on the HUD's stage, the first one large. */
export const hudStage = createStore<string[]>([]);

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * Changes the stage inside a view transition, so the core shrinks into its corner and the
 * panels grow and swap places instead of jumping. Browsers without it (or reduced motion) just
 * switch.
 */
export function morph(update: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (typeof doc.startViewTransition !== "function" || window.matchMedia?.(REDUCED).matches) return update();
  // Names exist only while morphing (styles/motion.css, [data-morphing] .jv-vt): WebKit stops
  // painting an iframe (an HTML report) inside an element that keeps a view-transition-name.
  const root = document.documentElement;
  root.dataset.morphing = "";
  const t = doc.startViewTransition(() => flushSync(update)) as { finished?: Promise<void> } | undefined;
  const done = () => delete root.dataset.morphing;
  if (t?.finished) t.finished.then(done, done);
  else done();
}

/** Pure: `id` to the front (or kept at the front), at most STAGE_MAX. */
export function staged(list: readonly string[], id: string): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, STAGE_MAX);
}

export const stageArtifact = (id: string) => {
  if (hudStage.get()[0] === id) return;
  morph(() => hudStage.set((l) => staged(l, id)));
};
export const unstageArtifact = (id: string) => morph(() => hudStage.set((l) => l.filter((x) => x !== id)));

/** A view-transition-name for an id (only letters, digits and dashes are safe). */
export const vtName = (prefix: string, id: string) => `${prefix}-${id.replace(/[^a-zA-Z0-9-]/g, "-")}`;
