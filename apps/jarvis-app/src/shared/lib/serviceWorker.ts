/** Offline shell. Only in production builds; dev uses Vite's module graph. */
export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app works without it; it only adds the offline shell.
    });
  });
}
