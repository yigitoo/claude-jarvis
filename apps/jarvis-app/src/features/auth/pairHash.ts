/**
 * `jarvis pair` prints a QR for <baseUrl>/#pair=<code>. We read the code once at boot,
 * keep it in memory only, and immediately remove it from the URL (history, screenshots,
 * and the installed app's start URL never see it).
 */
let pending: string | null = null;

export function consumePairHash(loc: Location = window.location, hist: History = window.history): string | null {
  const m = /^#\/?pair=([A-Za-z0-9_-]{6,32})/.exec(loc.hash);
  if (m?.[1]) {
    pending = m[1];
    hist.replaceState(null, "", `${loc.pathname}${loc.search}#/`);
  }
  return pending;
}

export function pendingPairCode(): string | null {
  return pending;
}

export function clearPendingPairCode(): void {
  pending = null;
}
