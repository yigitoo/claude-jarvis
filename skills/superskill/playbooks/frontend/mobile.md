# Mobile (PWA, React Native/Expo, store release)

## Purpose / When to use

Ship a product people use on their phones: decide PWA vs cross-platform vs native, build it with mobile UX rules, add offline and push, and get through the app stores. Use it in Design whenever the PRD names phone users, "app", "install", "notifications" or "offline"; for any responsive web work that must feel native; and before a store submission.

How the UI *works* (architecture, data, a11y, tests) is in `playbooks/frontend/frontend.md`; how it *looks and moves* is in `playbooks/frontend/ui-taste/GUIDE.md` (use its motion budget and `prefers-reduced-motion` rules). This file adds what is specific to phones.

```
IRON LAW: TEST ON REAL PHONES - ONE iOS, ONE ANDROID - BEFORE CALLING MOBILE WORK DONE.
Desktop devtools emulation does not show safe areas, keyboards, install flows,
push permission prompts, thumb reach or real network and CPU.
```

## Process

1. **Decide the platform** with the matrix below; record it in an ADR.
2. **Design for thumbs and small screens first** (mobile UX rules); then scale up.
3. **Build** with the PWA or Expo checklist; offline and push only if the PRD needs them.
4. **Verify** on real devices (iOS Safari + installed, Android Chrome + installed): screenshots per state, install flow, push, offline, deep links.
5. **Release**: PWA = normal deploy; stores = release checklist below (plan 1-3 weeks for first submissions).

## Decision matrix: PWA vs Expo (React Native) vs native

| Factor | PWA | Expo / React Native | Native (Swift/Kotlin) |
|---|---|---|---|
| Team already ships web (React) | Best | Good (shared logic/types, new UI primitives) | New skills |
| Distribution | URL, install from browser; no store review | App Store + Play (EAS Build/Submit) | App Store + Play |
| Push notifications | Yes (iOS only for Home Screen web apps, 16.4+) | Yes (full) | Yes (full) |
| Background work, geofencing, BLE, NFC, HealthKit, widgets, deep OS integration | Limited/none on iOS | Most via modules; custom native modules when missing | Everything |
| Offline | Service worker + IndexedDB | Full (SQLite, file system) | Full |
| Perf for heavy graphics/animation | OK for most apps | Good | Best |
| Update speed | Instant | Store review; JS/asset OTA updates via EAS Update within store rules | Store review |
| Store presence / discovery / in-app purchases | No store (Android TWA possible) | Yes | Yes |
| Cost to build and maintain | Lowest | Medium | Highest (two codebases) |

Default: **PWA** when the app is mostly forms, lists, content, chat and notifications (this is how `apps/jarvis-app` ships). **Expo** when you need store presence, deep device APIs or reliable background behavior. **Native** when the product *is* the platform capability (camera pipeline, AR, watch, widgets-first) or perf is the product.

## Mobile UX rules

- **Touch targets**: at least 44x44 pt (Apple HIG) / 48x48 dp (Material); WCAG 2.2 2.5.8 sets a 24x24 CSS px floor - design to the platform size, never below the floor. Space adjacent targets.
- **Thumb zones**: primary actions in the bottom half (bottom nav, bottom sheets, sticky bottom CTA); destructive actions away from the easy-reach zone and confirmed; top corners are for rare actions.
- **Safe areas**: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` and pad with `env(safe-area-inset-top|bottom|left|right)`; never put tappable UI under the home indicator or notch. React Native: `react-native-safe-area-context`.
- **Viewport units**: use `dvh`/`svh` instead of `100vh` (mobile browser bars change height).
- **Keyboard**: correct `inputmode`/`type` (`email`, `tel`, `numeric`), `autocomplete` attributes, `enterkeyhint`; the focused input stays visible above the keyboard; font size >= 16px on inputs to avoid iOS zoom.
- **Gestures**: every gesture has a visible alternative (swipe-to-delete also has a button; WCAG 2.5.1/2.5.7); don't hijack the system back-swipe or edge gestures; pull-to-refresh only on lists.
- **Haptics**: light, meaningful (success, selection, error) and rare. Native: Expo Haptics / platform APIs. Web: the Vibration API is not available in iOS Safari - treat haptics on web as optional enhancement.
- **Feedback under 100 ms**: pressed states, optimistic UI for safe actions, skeletons for loads (`frontend.md` section 8).
- **Motion**: respect reduced motion; no parallax or heavy effects on low-end Android (`ui-taste/GUIDE.md`).
- **Networks**: design for slow 3G-like conditions and offline (below); test with CPU and network throttling.
- **Dark mode and dynamic type**: support system dark mode and text scaling up to 200% without clipping.

## PWA checklist

**Manifest** (`/manifest.webmanifest`, linked from every page):

```json
{
  "id": "/", "name": "Acme Tasks", "short_name": "Acme",
  "start_url": "/?source=pwa", "scope": "/", "display": "standalone",
  "theme_color": "#0b0b0c", "background_color": "#0b0b0c",
  "icons": [
    { "src": "/icons/192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

Also `<link rel="apple-touch-icon" href="/icons/180.png">` and a `theme-color` meta for iOS.

**Install**:
- Chrome/Android fires `beforeinstallprompt` only when the app is not installed, served over HTTPS, the user has interacted with the page, and the manifest has `name`/`short_name`, 192 and 512 px icons, `start_url`, and `display` of `fullscreen`, `standalone`, `minimal-ui` or `window-controls-overlay` (web.dev install criteria). Save the event and show your own install button at a moment of value, not on first load.
- iOS has no install prompt event: show a short "Share -> Add to Home Screen" hint for Safari users (detect `navigator.standalone` / `display-mode: standalone` to hide it once installed).

**Service worker and offline strategies** (use Workbox or the framework's PWA plugin rather than hand-writing caching):

| Resource | Strategy |
|---|---|
| App shell (HTML/JS/CSS of the build) | Precache at install; versioned; update on new deploy with a "new version - reload" toast |
| Static assets, fonts, images | Cache-first with expiry and max entries |
| API reads that may be stale | Stale-while-revalidate |
| API reads that must be fresh | Network-first with timeout, fall back to cache + "offline" badge |
| Writes while offline | Queue in IndexedDB; replay with idempotency keys (`api-design.md`) when online; show pending state |
| Auth, payments, anything per-user sensitive | Network-only; never cache responses containing tokens |

- Provide an offline fallback page. Version caches and delete old ones on `activate`.
- Storage can be evicted by the browser: request `navigator.storage.persist()` where it matters, keep the server as source of truth, never keep the only copy of user data on the device.

**Push notifications (Web Push)**:
- Uses the Push API + Notifications API + a service worker, with VAPID keys on your server; store subscriptions per device; delete on `410 Gone`.
- **iOS/iPadOS 16.4+**: Web Push works only for web apps **added to the Home Screen** whose manifest `display` is `standalone` or `fullscreen`; the permission request must come from a **direct user interaction** (e.g. a "Turn on notifications" button) (WebKit, "Web Push for Web Apps on iOS and iPadOS"). Since iOS/iPadOS 18.4, Declarative Web Push lets Home Screen web apps show notifications without a service worker handling the push - feature-detect, keep the service-worker path for other browsers.
- Ask for permission after the user understands the value (never on first load); explain what you'll send; let them choose topics; respect quiet hours; every notification deep-links to the relevant screen.
- Payloads carry no secrets (they pass through the push service); fetch details after open if sensitive.

## React Native / Expo checklist

- Start with Expo (managed workflow, Expo Router) unless a hard native requirement blocks it; add native code via config plugins/dev builds when needed.
- Share types, API client (generated from the contract) and validation schemas with the web app; don't share UI components unless a cross-platform UI layer is chosen deliberately.
- Lists with virtualization (`FlatList`/`FlashList`); images with caching; avoid re-render storms (profile with React DevTools and the React Native performance monitor).
- Secure storage for tokens (`expo-secure-store` / Keychain / Keystore), never AsyncStorage for secrets.
- OTA updates (EAS Update) for JS/asset fixes only; native changes need a store build. Keep OTA changes within store rules (no changing the app's primary purpose).
- Crash reporting and analytics wired before beta; test on a low-end Android device.

## Deep links

- **Universal Links (iOS)**: host `https://<domain>/.well-known/apple-app-site-association` (JSON, no redirect, correct content type) and add Associated Domains to the app.
- **App Links (Android)**: host `https://<domain>/.well-known/assetlinks.json` with the app's signing certificate fingerprint; intent filters with `autoVerify`.
- PWAs: links within `scope` open the installed app on Android; on iOS behavior is limited - design links to work in the browser too.
- Every link has a web fallback; route parameters are validated like any input; test cold start, warm start and logged-out states; push notifications and emails use the same links.

## App store release checklist

**Both stores**
- [ ] App name, icon, screenshots per required device size, description, keywords, support URL, privacy policy URL
- [ ] Test accounts and review notes for reviewers (log-in-required apps get rejected without them)
- [ ] Crash-free beta on real devices (TestFlight / Play internal or closed testing)
- [ ] Versioning: user-facing version (SemVer) + monotonically increasing build number
- [ ] Analytics/tracking disclosed consistently with the privacy policy

**Apple App Store**
- [ ] Apple Developer Program membership; bundle ID; signing certificates and provisioning profiles (EAS or Xcode automatic signing)
- [ ] **App Privacy details** ("privacy nutrition labels") filled in App Store Connect to match actual data collection, including third-party SDKs
- [ ] Privacy manifest (`PrivacyInfo.xcprivacy`) for your app and SDKs that use required-reason APIs
- [ ] App Tracking Transparency prompt if you track across apps/sites
- [ ] If users can create accounts in the app, they can also delete their account in the app
- [ ] Read the current App Review Guidelines (developer.apple.com/app-store/review/guidelines) - especially in-app purchase rules for digital goods, login services and minimum functionality (a thin website wrapper is a common rejection)

**Google Play**
- [ ] Play Console account; Play App Signing; upload an Android App Bundle (AAB)
- [ ] Meet the current target API level requirement (it rises yearly - check Play Console)
- [ ] **Data safety** form matches actual collection and SDKs; content rating questionnaire; target audience
- [ ] New **personal** developer accounts must run a closed test with at least 12 testers opted in for 14 continuous days before applying for production access - plan it into the timeline
- [ ] Staged rollout (e.g. 5% -> 20% -> 100%) with crash/ANR monitoring

## Red flags

| Thought | Reality |
|---|---|
| "It looks fine in Chrome devtools mobile mode" | Test on real phones. Safe areas, keyboard and install flows differ. |
| "We need an app in the stores" (for a forms-and-lists product) | A PWA may ship in days with push. Check the matrix first. |
| "Ask for notification permission on first load" | Most users deny, and on iOS it only works after Add to Home Screen. Ask at the moment of value. |
| "Cache everything in the service worker" | You'll serve stale auth state and old builds forever. Strategy per resource. |
| "Swipe is the only way to delete" | Gesture-only actions fail accessibility. Add a visible control. |
| "We'll fill in the privacy labels later" | Mismatched privacy details get apps rejected or pulled. |
| "OTA lets us skip review" | Only for JS/assets within store rules; native changes need a build. |

## Outputs

- Platform ADR; manifest, icons, service worker config; push setup; deep-link association files; device test screenshots in the report; store listing assets and release checklist

## Related

- `playbooks/frontend/frontend.md`, `playbooks/frontend/ui-taste/GUIDE.md`, `playbooks/engineering/performance.md`, `playbooks/engineering/qa.md`
- `playbooks/backend/api-design.md` (idempotency for offline writes), `playbooks/backend/security.md`, `playbooks/marketing/launch.md`, `playbooks/pm/delivery.md`
