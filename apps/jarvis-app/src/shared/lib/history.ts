/**
 * In-app history: every screen can go back to the one before it. The router uses hash URLs,
 * so the browser's own history holds the trail; we only count how deep inside the app we are,
 * so "back" never leaves the app (a fresh window, or a deep link, falls back to a parent path).
 */
const KEY = "jarvis.historyDepth";

function depth(): number {
  const n = Number(window.history.state?.[KEY]);
  return Number.isFinite(n) ? n : 0;
}

/** Called on every in-app navigation (hash change) to stamp the entry with its depth. */
export function trackHistory(): () => void {
  let last = depth();
  const stamp = () => {
    const state = window.history.state ?? {};
    if (typeof state[KEY] === "number") {
      last = state[KEY];
      return;
    }
    last += 1;
    window.history.replaceState({ ...state, [KEY]: last }, "");
  };
  if (typeof window.history.state?.[KEY] !== "number") window.history.replaceState({ ...(window.history.state ?? {}), [KEY]: 0 }, "");
  window.addEventListener("hashchange", stamp);
  window.addEventListener("popstate", stamp);
  return () => {
    window.removeEventListener("hashchange", stamp);
    window.removeEventListener("popstate", stamp);
  };
}

export const canGoBack = (): boolean => depth() > 0;

/** Back to the previous screen; with nothing before it, to `fallback` (the parent screen). */
export function goBack(navigate: (to: string) => void, fallback = "/"): void {
  if (canGoBack()) window.history.back();
  else navigate(fallback);
}
