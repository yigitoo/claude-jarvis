import { PAIR_FRAGMENT_PREFIX } from "@superskill/protocol";

const ROOT_PATHS = new Set(["/", "/index.html"]);

/**
 * The app routes on the hash (it works on any static host), but the desktop app and the
 * daemon's SPA fallback open real paths such as /hud or /t/abc. Move such a path into the
 * hash before the router starts, so both forms reach the same screen.
 */
export function pathToHashRoute(): void {
  const { pathname, search, hash } = window.location;
  if (ROOT_PATHS.has(pathname) || hash.startsWith("#/") || hash.startsWith(PAIR_FRAGMENT_PREFIX)) return;
  window.history.replaceState(null, "", `/${search}#${pathname}`);
}
