---
name: mobile-and-pwa
description: Use when a product must work on phones - "app", "install", "home screen", "push notifications", "offline", App Store or Play Store - when choosing PWA vs Expo vs native, adding a manifest, service worker or deep links, when mobile layout breaks (safe areas, keyboard, 100vh) or a web app "feels wrong on my phone", or when animating in React Native/Expo or writing Swift.
---

# Mobile and PWA

## Overview

Phones change the rules: thumbs instead of cursors, keyboards that cover half the screen, notches, flaky networks, install flows and store reviewers. Most products do not need a native app; the ones that do need it for a specific capability.

**Core principle:** pick the platform from the capabilities the product needs, then prove the experience on real devices. Desktop emulation is a sketch, not evidence.

This skill adds the phone-specific layer. How the UI works (data, state, a11y, tests) is `frontend-architecture`; how it looks and moves is `ui-taste`.

## When to Use

- Design phase whenever the PRD names phone users, "app", "install", "notifications" or "offline".
- Any responsive web work that must feel native.
- Adding a manifest, service worker, push, deep links, or an Expo app.
- Before a store submission (first submissions take 1-3 weeks of calendar time).
- Symptoms: content hidden under the notch or home indicator, input hidden by the keyboard, iOS zooming on focus, layout jumping when the browser bar hides, push working on Android but not iOS, users stuck on an old build.

**Not for:** desktop-only apps (Tauri/Electron: use `frontend-architecture` + the project's desktop conventions); backend push infrastructure at scale (`backend-architecture`, `scalability`).

## Core rule

Mobile work is verified on real phones - one iOS, one Android - when you have them. If no physical device was used, report DONE_WITH_CONCERNS and list what was not verified.

Devtools device mode does not show safe areas, the real keyboard, install flows, push permission prompts, thumb reach, or real CPU and network. "Looks fine in Chrome mobile view" is not evidence.

When no physical device is available, use cloud devices (BrowserStack, Sauce Labs, Firebase Test Lab) or simulators/emulators as a fallback, and list what remains untested (push, install).

## The Process

### 1. Decide the platform (write an ADR)
- [ ] List the capabilities the PRD needs (push, offline, background sync, camera, BLE/NFC, HealthKit, widgets, in-app purchase, store presence).
- [ ] Run the decision matrix below; record the choice with `../superskill/templates/adr.md`.

### 2. Design for thumbs first
- [ ] Apply the mobile UX rules (below) at 360-390 px width first, then scale up.
- [ ] Primary actions in the bottom half; every gesture has a visible alternative.

### 3. Build
- [ ] PWA: follow `references/pwa-checklist.md` (manifest, install, service worker strategies, update flow, push).
- [ ] Expo: follow `references/expo-vs-pwa.md` (Expo checklist, secure storage, OTA rules).
- [ ] Offline and push only if the PRD needs them - each adds real complexity.
- [ ] Deep links with web fallback.

### 4. Verify on devices
- [ ] iOS Safari (browser and installed), Android Chrome (browser and installed): every UI state, keyboard on every form, safe areas in portrait and landscape.
- [ ] Install flow, push opt-in and delivery, offline behavior, deep link cold and warm start, logged-out deep link.
- [ ] Throttled network (Slow 4G / 3G profile) and a low-end Android device or CPU throttling.
- [ ] Screenshots per state attached to the report.

### 5. Release
- [ ] PWA: normal deploy; confirm the update flow serves the new build.
- [ ] Stores: release checklist in `references/expo-vs-pwa.md`; plan Google Play closed-testing time for new personal accounts.
- [ ] **REQUIRED:** use the `shipping-releases` skill for versioning and release notes.

## Decision Matrix

| Factor | PWA | Expo / React Native | Native (Swift/Kotlin) |
|---|---|---|---|
| Team already ships React web | Best | Good (shared logic/types, new UI primitives) | New skills |
| Distribution | URL; install from browser; no review | App Store + Play (EAS Build/Submit) | App Store + Play |
| Push | Yes; on iOS only for Home Screen web apps (16.4+) | Full | Full |
| Background work, geofencing, BLE, NFC, HealthKit, widgets | Limited/none on iOS | Most via modules; custom native modules when missing | Everything |
| Offline | Service worker + IndexedDB (evictable) | Full (SQLite, file system) | Full |
| Heavy graphics/animation | OK for most apps | Good | Best |
| Update speed | Instant | Store review; JS/asset OTA via EAS Update within store rules | Store review |
| Store presence, in-app purchase | No (Android TWA possible) | Yes | Yes |
| Cost | Lowest | Medium | Highest (two codebases) |

Defaults:
- **PWA** when the app is mostly forms, lists, content, chat and notifications. (This is how `apps/jarvis-app` ships.)
- **Expo** when you need store presence, deep device APIs or reliable background behavior.
- **Native** when the product *is* the platform capability (camera pipeline, AR, watch, widgets-first) or performance is the product.

Worked example: "Team task app; users want reminders on their phone and quick capture offline; no hardware APIs." -> PWA. Push covers reminders (iOS users must add to Home Screen - design an onboarding step for it), offline capture via an IndexedDB queue. Revisit if users need lock-screen widgets or the iOS Home Screen requirement measurably kills push opt-in.

## Mobile UX Rules

| Rule | Detail |
|---|---|
| Touch targets | 44x44 pt (Apple HIG) / 48x48 dp (Material). WCAG 2.2 2.5.8 floor is 24x24 CSS px - design to platform size. Space adjacent targets. |
| Thumb zones | Primary actions bottom half (bottom nav, sheets, sticky CTA); destructive actions out of easy reach and confirmed; top corners for rare actions. |
| Safe areas | `viewport-fit=cover` + `env(safe-area-inset-*)` padding; nothing tappable under the home indicator or notch. RN: `react-native-safe-area-context`. |
| Viewport height | `dvh`/`svh`/`lvh` instead of `100vh` (browser bars change height). |
| Keyboard | Correct `type`/`inputmode`, `autocomplete`, `enterkeyhint`; focused input stays visible; input font-size >= 16 px (prevents iOS focus zoom). |
| Gestures | Every gesture has a visible control (swipe-to-delete also has a button); never hijack system back-swipe/edge gestures; pull-to-refresh only on lists. |
| Haptics | Light, meaningful, rare. Vibration API is not available in iOS Safari - treat web haptics as optional. |
| Feedback < 100 ms | Pressed states, optimistic UI for safe actions, skeletons for loads. |
| Motion | Respect reduced motion; no parallax or heavy effects on low-end Android (`ui-taste` motion budget). |
| Network | Design for slow and offline; test throttled. |
| Dark mode, text scaling | Follow system dark mode; text scales to 200% without clipping. |

<Bad>
```css
.screen { height: 100vh; }                 /* jumps when the URL bar hides */
.tabbar { position: fixed; bottom: 0; }    /* sits under the iPhone home indicator */
input { font-size: 14px; }                 /* iOS zooms the page on focus */
```
</Bad>

<Good>
```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
```
```css
.screen { min-height: 100dvh; }
.tabbar {
  position: fixed; inset-inline: 0; bottom: 0;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}
input, select, textarea { font-size: 16px; }
```
```html
<input type="email" inputmode="email" autocomplete="email" enterkeyhint="next">
<input type="text" inputmode="numeric" autocomplete="one-time-code" enterkeyhint="done">
```
</Good>

## Deep Links (summary)

- iOS Universal Links: `https://<domain>/.well-known/apple-app-site-association` (JSON, no redirect) + Associated Domains entitlement.
- Android App Links: `https://<domain>/.well-known/assetlinks.json` with the signing certificate SHA-256 fingerprint + intent filters with `autoVerify`.
- PWAs: links inside `scope` can open the installed app on Android; on iOS, design links to work in the browser too.
- Every link has a web fallback; route params validated like any input; test cold start, warm start and logged-out. Push and email use the same links.

Example files: `references/expo-vs-pwa.md`.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "It looks fine in devtools mobile mode" | Safe areas, keyboard, install and push differ on real phones. Test there. |
| "We need to be in the stores" (forms-and-lists product) | A PWA can ship in days with push. Run the matrix; store presence must earn its cost. |
| "Ask for notification permission on load" | Most users deny, and on iOS it only works after Add to Home Screen and a user gesture. Ask at the moment of value. |
| "Cache everything in the service worker" | You will serve stale auth and old builds forever. Strategy per resource. |
| "Swipe is the only way to delete" | Gesture-only actions fail accessibility and discoverability. Add a control. |
| "Privacy labels later" | Mismatched privacy details get apps rejected or pulled. |
| "OTA lets us skip review" | Only for JS/assets within store rules; native changes need a build. |
| "Offline is easy, just cache the API" | Offline writes need a queue, idempotency and conflict handling. Scope it or skip it. |

## Red Flags - STOP

- No real-device test planned, or "simulator only" reported as done.
- `100vh` on a full-screen layout; fixed bottom UI without safe-area padding.
- `Notification.requestPermission()` called outside a click handler or on first load.
- Service worker caching API responses with `Authorization` headers or tokens.
- Tokens stored in `localStorage` (web) or AsyncStorage (RN).
- A store submission without reviewer test credentials.
- A first Play Store launch date that ignores the 14-day closed test (new personal accounts).

## Quick Reference

| Need | Do |
|---|---|
| Installable PWA (Chrome) | HTTPS, manifest with name/short_name, 192+512 icons, start_url, display standalone |
| iOS install | No prompt event; show "Share -> Add to Home Screen" hint in Safari |
| iOS web push | 16.4+, Home Screen app, `display: standalone`/`fullscreen`, permission from a user gesture |
| Offline caching | Workbox; per-resource strategy (see reference) |
| Offline writes | IndexedDB queue + idempotency keys + replay |
| RN start | Expo + Expo Router; dev builds when native modules needed |
| RN secrets | `expo-secure-store` (Keychain/Keystore) |
| OTA | EAS Update for JS/assets only |
| Android first release (new personal account) | Closed test, >= 12 testers opted in, 14 continuous days |

## Definition of Done Checklist

- [ ] Platform ADR written
- [ ] UX rules applied: targets, thumb zones, safe areas, dvh, keyboard attributes, gesture alternatives
- [ ] PWA or Expo checklist completed for the features in scope
- [ ] Push opt-in at a moment of value; deep links from notifications work
- [ ] Offline behavior matches the PRD; nothing sensitive cached
- [ ] Real-device test on iOS and Android with screenshots in the report
- [ ] Store checklist completed (if shipping to stores)

## Integration

- **Before:** `product-discovery` / `writing-prds` (which phone capabilities matter), `choosing-a-stack` (platform ADR context).
- **Builds on:** `frontend-architecture` (data, state, a11y, tests), `ui-taste` (visuals, motion budget).
- **Web motion on phones:** `gestures` (drag, swipe, sheets), `animate`, `apple-design`.
- **Uses:** `api-design` (idempotency for offline writes), `security-hardening` (token storage, push payloads), `browser-qa` (device pass), `performance-optimization` (low-end devices).
- **After:** `shipping-releases`, `launch-planning` (store listing is launch copy - `copywriting`).
- **Shared assets:** `../superskill/templates/adr.md`, `../superskill/templates/report.md`, `../superskill/templates/release-notes.md`.

## References

- `references/pwa-checklist.md` - manifest, install UX, service worker strategies with Workbox code, update flow, offline queue, Web Push end to end, iOS specifics.
- `references/expo-vs-pwa.md` - extended decision guide, Expo/React Native checklist, deep-link association files, App Store and Google Play release checklists.
- `references/native-feel.md` - making a web app feel native on a phone: sticky hover, tap flash, 100vh, input zoom, tap delay, overscroll, safe areas, long-press selection, carousels, status bar; symptom table and baseline CSS.
- `references/expo-motion.md` - motion in React Native/Expo: the build sequence (Reanimated, Gesture Handler), UI-thread rules, haptics, reduced motion, 120fps, and recipes (press, sheets, swipe-to-delete, headers, screen transitions).
- `references/swift.md` - native iOS: modern Swift, Swift 6 concurrency, Sendable, SwiftUI concurrency, generics, performance and ARC, Swift Testing, migration.
