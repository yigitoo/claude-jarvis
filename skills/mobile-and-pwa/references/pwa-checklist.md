# PWA checklist

Reference for `mobile-and-pwa`. Use Workbox or the framework's PWA plugin (`vite-plugin-pwa`, `@serwist/next`, SvelteKit service worker + Workbox modules) instead of hand-writing caching logic.

## 1. Manifest

`/manifest.webmanifest`, linked from every page with `<link rel="manifest" href="/manifest.webmanifest">`.

```json
{
  "id": "/",
  "name": "Acme Tasks",
  "short_name": "Acme",
  "description": "Capture and finish team tasks from your phone.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "theme_color": "#0b0b0c",
  "background_color": "#0b0b0c",
  "icons": [
    { "src": "/icons/192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screens/list-mobile.png", "sizes": "1080x1920", "type": "image/png", "form_factor": "narrow", "label": "Task list" },
    { "src": "/screens/list-wide.png", "sizes": "1920x1080", "type": "image/png", "form_factor": "wide", "label": "Task list on desktop" }
  ],
  "shortcuts": [{ "name": "New task", "url": "/tasks/new?source=shortcut" }]
}
```

- `id` keeps the app identity stable if `start_url` changes later. Set it on day one.
- Maskable icon: keep the logo inside the central safe zone (a circle of 40% radius); check with maskable.app.
- `screenshots` enable the richer install dialog on Android/desktop Chrome.
- iOS still reads: `<link rel="apple-touch-icon" href="/icons/180.png">` and `<meta name="theme-color" content="#0b0b0c">`.

## 2. Install UX

**Chrome/Edge/Android.** `beforeinstallprompt` fires only when: served over HTTPS; not already installed; the user has interacted with the page; the manifest has `name` or `short_name`, 192 and 512 px icons, `start_url`, and `display` of `fullscreen`, `standalone`, `minimal-ui` or `window-controls-overlay` (web.dev install criteria). Browsers may change heuristics; feature-detect.

```ts
let deferred: BeforeInstallPromptEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();          // suppress the mini-infobar; show our button at a moment of value
  deferred = e as BeforeInstallPromptEvent;
  showInstallButton(true);
});
installButton.onclick = async () => {
  if (!deferred) return;
  deferred.prompt();
  const { outcome } = await deferred.userChoice; // "accepted" | "dismissed"
  track("pwa_install_prompt_answered", { outcome });
  deferred = null; showInstallButton(false);
};
window.addEventListener("appinstalled", () => track("pwa_installed"));
```

**iOS/iPadOS.** No install event. In Safari, show a one-time hint ("Tap Share, then Add to Home Screen") after the user has seen value. Hide it when installed:

```ts
const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
```

When to offer install: after the first successful core action (task created, report generated), not on first load. If push matters on iOS, explain that installing is what enables notifications.

## 3. Caching strategies by resource

| Resource | Strategy | Notes |
|---|---|---|
| App shell (built HTML/JS/CSS) | Precache, versioned by build hash | Update flow below |
| Static assets, fonts, images | CacheFirst with expiration (max entries + max age) | Fonts: cache opaque responses only if you accept the risk |
| API reads that may be stale | StaleWhileRevalidate | Show "updated x min ago" if staleness matters |
| API reads that must be fresh | NetworkFirst with a short timeout, cache fallback | Show an "offline" badge on fallback |
| Writes while offline | IndexedDB queue, replay with idempotency keys | Background Sync where supported; replay on `online` otherwise |
| Auth, payments, per-user sensitive data | NetworkOnly | Never cache responses carrying tokens |
| Navigation when offline | Offline fallback page | Precache `/offline.html` |

```ts
// sw.ts (Workbox modules, bundled by your build tool)
import { precacheAndRoute, cleanupOutdatedCaches } from "workbox-precaching";
import { registerRoute, setCatchHandler, NavigationRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst, StaleWhileRevalidate, NetworkOnly } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";

declare const self: ServiceWorkerGlobalScope;
precacheAndRoute(self.__WB_MANIFEST);        // injected by the build
cleanupOutdatedCaches();

registerRoute(({ request }) => request.destination === "image",
  new CacheFirst({ cacheName: "img", plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * 86400 })] }));

registerRoute(({ url }) => url.pathname.startsWith("/api/auth") || url.pathname.startsWith("/api/billing"),
  new NetworkOnly());

registerRoute(({ url, request }) => url.pathname.startsWith("/api/projects") && request.method === "GET",
  new NetworkFirst({ cacheName: "api-projects", networkTimeoutSeconds: 3,
    plugins: [new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 86400 })] }));

setCatchHandler(async ({ request }) =>
  request.destination === "document" ? (await caches.match("/offline.html"))! : Response.error());
```

Rules:
- Version caches; delete old ones on `activate` (`cleanupOutdatedCaches` does this for precache).
- Do not cache responses that vary per user unless the cache is cleared on logout. On logout: `caches.keys()` -> delete per-user caches, clear IndexedDB.
- Storage is evictable. Call `navigator.storage.persist()` where losing data hurts; keep the server as source of truth; never keep the only copy of user data on the device.

## 4. Update flow

The classic PWA bug: users stuck on an old build because the new service worker waits.

```ts
// app side
import { Workbox } from "workbox-window";
const wb = new Workbox("/sw.js");
wb.addEventListener("waiting", () => {
  showToast("A new version is available.", { action: "Reload", onAction: () => {
    wb.addEventListener("controlling", () => window.location.reload());
    wb.messageSkipWaiting();
  }});
});
wb.register();
```

- Never call `skipWaiting()` unconditionally if old pages could break against new assets mid-session.
- Serve `sw.js` with `Cache-Control: no-cache` so browsers check for updates.
- Old API clients: keep the API backward-compatible for at least one release (see `api-design`).

## 5. Offline writes

```ts
// Minimal queue (use idb-keyval or Dexie in practice)
type Pending = { id: string; url: string; method: string; body: unknown; idempotencyKey: string; createdAt: string };

async function submit(op: Omit<Pending, "id" | "createdAt">) {
  if (navigator.onLine) {
    try { return await send(op); } catch (e) { if (!isNetworkError(e)) throw e; }
  }
  await queue.add({ ...op, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
  ui.markPending(op);                         // show "Will sync when online"
}

async function replay() {
  for (const op of await queue.all()) {
    const res = await send(op);               // same Idempotency-Key -> server dedupes
    if (res.ok || res.status === 409 || res.status === 422) await queue.remove(op.id); // conflict/invalid: surface to user
  }
}
window.addEventListener("online", replay);
```

Requirements: the server honors `Idempotency-Key` (see `api-design`); conflicts are surfaced to the user, not silently dropped; pending items are visible.

## 6. Web Push end to end

Pieces: Push API + Notifications API + service worker + VAPID key pair on the server; subscriptions stored per device.

**iOS/iPadOS specifics (WebKit):**
- Web Push works on iOS/iPadOS 16.4+ only for web apps **added to the Home Screen** with manifest `display` of `standalone` or `fullscreen`.
- The permission request must come from a **direct user interaction** (a tap on "Turn on notifications").
- iOS/iPadOS 18.4 added Declarative Web Push for Home Screen web apps (notifications without a service worker handling the push). Feature-detect; keep the service-worker path for other browsers.

```ts
// client: only inside a click handler
async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return track("push_permission_answered", { result: perm });
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
  await api.POST("/push-subscriptions", { body: sub.toJSON() as any });
  track("push_permission_answered", { result: "granted" });
}
```

```ts
// sw.ts
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(data.title ?? "Update", {
    body: data.body, tag: data.tag, data: { url: data.url ?? "/" }, icon: "/icons/192.png",
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url)); // deep link to the relevant screen
});
```

```ts
// server (Node, web-push library)
import webpush from "web-push";
webpush.setVapidDetails("mailto:ops@example.com", process.env.VAPID_PUBLIC!, process.env.VAPID_PRIVATE!);
try {
  await webpush.sendNotification(sub, JSON.stringify({ title: "Task assigned", body: "Write launch post", url: "/tasks/42" }), { TTL: 3600 });
} catch (e: any) {
  if (e.statusCode === 404 || e.statusCode === 410) await deleteSubscription(sub.endpoint); // expired
}
```

Product rules:
- Ask after the user understands the value; explain what you will send; let them pick topics; respect quiet hours.
- Every notification deep-links to the relevant screen.
- Payloads carry no secrets (they pass through the push service; payloads are encrypted, but keep them minimal anyway); fetch details after open if sensitive.
- Measure: opt-in rate, delivery, open rate, unsubscribes; too many pushes -> permission revoked.

## 7. Verification on devices

| Check | iOS Safari | iOS Home Screen | Android Chrome | Android installed |
|---|---|---|---|---|
| Safe areas portrait/landscape | x | x | x | x |
| Keyboard does not cover focused input | x | x | x | x |
| Install prompt / hint | hint | - | prompt | - |
| Push opt-in and delivery | - | x | x | x |
| Offline: shell loads, fallback page, queued write replays | x | x | x | x |
| Update toast after deploy | x | x | x | x |
| Deep link from notification | - | x | x | x |

Lighthouse no longer has a PWA category (removed in Lighthouse 12); verify installability in Chrome DevTools > Application > Manifest and on devices.
