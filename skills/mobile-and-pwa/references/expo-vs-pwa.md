# Expo vs PWA (and native), deep links, store release

Reference for `mobile-and-pwa`.

## 1. Decision guide in questions

Answer in order; the first "yes" usually decides.

1. Is the product itself a device capability (camera pipeline, AR, watchOS/Wear, widgets-first, CarPlay, heavy 3D)? -> **Native** (or Expo with substantial custom native modules - prototype the hardest capability first).
2. Do you need reliable background execution, geofencing, BLE/NFC, HealthKit/Health Connect, or in-app purchase of digital goods? -> **Expo** (check the module exists; budget for a custom module if not).
3. Is store presence a business requirement (enterprise MDM, users search the store, partners require it)? -> **Expo**.
4. Must iOS users get push without installing to the Home Screen? -> **Expo** (iOS web push requires Home Screen install).
5. Otherwise -> **PWA**. Revisit when a measured limit bites (e.g. iOS push opt-in too low because of the install step).

Hybrid paths:
- PWA now, Expo later: share the generated API client, types and validation schemas from day one; keep business logic out of components.
- Android-only store presence for a PWA: Trusted Web Activity (Bubblewrap / PWABuilder) - same codebase, Play listing, Digital Asset Links required.
- Capacitor: wraps a web app in a native shell with plugins. Reasonable when the web app is the product and you need a few native APIs plus store presence; UI stays web.

Record the answers in the ADR so the decision can be revisited with evidence.

## 2. Expo / React Native checklist

Project:
- [ ] Start with Expo (Expo Router for navigation). Use development builds (`expo-dev-client`) as soon as you need a native module not in Expo Go.
- [ ] Native config via config plugins in `app.config.ts`; avoid hand-editing `ios/` and `android/` (prebuild regenerates them - Continuous Native Generation).
- [ ] React Native's New Architecture is the default in current RN/Expo releases; check third-party libraries support it before adding them.
- [ ] Shared with web: generated API client, types, Zod schemas, pure business logic. Not shared by default: UI components (unless you deliberately choose a cross-platform UI layer).

Performance:
- [ ] Long lists with `FlatList` tuned (`keyExtractor`, `getItemLayout` when fixed height) or FlashList.
- [ ] Images via `expo-image` (caching, placeholders).
- [ ] Animations on the UI thread (Reanimated); avoid JS-thread animation for gestures.
- [ ] Profile on a low-end Android device; watch re-render storms with React DevTools Profiler.

Security and data:
- [ ] Tokens in `expo-secure-store` (Keychain/Keystore). Never AsyncStorage for secrets.
- [ ] Certificate/hostname validation untouched; no debug network flags in release.
- [ ] Sensitive screens: consider screenshot blocking (`expo-screen-capture`) where the PRD requires it.

Delivery:
- [ ] EAS Build profiles: `development`, `preview` (internal distribution), `production`.
- [ ] EAS Update channels mapped to build profiles; `runtimeVersion` policy set so OTA updates only reach compatible binaries.
- [ ] OTA for JS/asset fixes only; native changes need a store build; stay within store rules (no changing the app's primary purpose via OTA).
- [ ] Crash reporting (Sentry or similar) and analytics wired before beta; source maps uploaded.
- [ ] Push via Expo Notifications (APNs/FCM credentials managed by EAS) or direct APNs/FCM.

```ts
// app.config.ts (excerpt)
export default {
  name: "Acme Tasks",
  slug: "acme-tasks",
  scheme: "acme",                               // custom scheme as fallback; prefer universal/app links
  ios: { bundleIdentifier: "com.acme.tasks", associatedDomains: ["applinks:acme.dev"] },
  android: {
    package: "com.acme.tasks",
    intentFilters: [{
      action: "VIEW", autoVerify: true,
      data: [{ scheme: "https", host: "acme.dev", pathPrefix: "/tasks" }],
      category: ["BROWSABLE", "DEFAULT"],
    }],
  },
  runtimeVersion: { policy: "appVersion" },
  plugins: ["expo-router", "expo-secure-store"],
};
```

## 3. Deep-link association files

Both must be served over HTTPS at the exact path, without redirects, with `Content-Type: application/json`.

`https://acme.dev/.well-known/apple-app-site-association` (no file extension):

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["ABCDE12345.com.acme.tasks"],
        "components": [
          { "/": "/tasks/*", "comment": "Task detail" },
          { "/": "/invite/*" }
        ]
      }
    ]
  }
}
```

`ABCDE12345` is the Apple Team ID. Apple fetches this via its CDN, so changes can take time to propagate; test with a fresh install.

`https://acme.dev/.well-known/assetlinks.json`:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.acme.tasks",
    "sha256_cert_fingerprints": ["AB:CD:...:EF"]
  }
}]
```

With Play App Signing, use the **app signing key** fingerprint from Play Console (not only your upload key). Verify with `adb shell pm get-app-links com.acme.tasks`.

Test matrix: link tapped from email, from notes app, from a push notification; app not installed (web fallback), installed and cold, installed and warm, logged out (login then continue to target).

## 4. Store release checklists

### Both stores
- [ ] App name, icon, screenshots for each required device size, description, keywords, support URL, privacy policy URL (copy from `copywriting`)
- [ ] Reviewer test account and review notes (login-required apps get rejected without them)
- [ ] Crash-free beta on real devices (TestFlight / Play internal or closed testing)
- [ ] Version: user-facing SemVer + monotonically increasing build number
- [ ] Analytics/tracking disclosures consistent with the privacy policy and the store forms

### Apple App Store
- [ ] Apple Developer Program membership; bundle ID; signing (EAS or Xcode automatic)
- [ ] App Privacy details in App Store Connect match actual collection, including third-party SDKs
- [ ] Privacy manifest (`PrivacyInfo.xcprivacy`) for the app and SDKs using required-reason APIs
- [ ] App Tracking Transparency prompt if you track across apps/sites
- [ ] Account deletion in-app if accounts can be created in-app
- [ ] Build uses the currently required minimum Xcode/SDK (Apple raises it yearly - check App Store Connect news)
- [ ] Re-read the current App Review Guidelines: in-app purchase rules for digital goods, login services, minimum functionality (a thin website wrapper is a common rejection under 4.2)

### Google Play
- [ ] Play Console account; Play App Signing; upload an Android App Bundle (AAB)
- [ ] Meet the current target API level requirement (rises yearly - check Play Console)
- [ ] Data safety form matches actual collection and SDKs; content rating questionnaire; target audience and content
- [ ] **New personal developer accounts** (created after 13 Nov 2023) must run a closed test with at least **12 testers opted in continuously for 14 days** before applying for production access (Play Console Help, verified Dec 2026). Recruit 15-20 testers so drop-outs do not break the 12 minimum; plan 3+ weeks.
- [ ] Organization accounts need a D-U-N-S number - allow time to obtain it
- [ ] Staged rollout (e.g. 5% -> 20% -> 50% -> 100%) watching crash and ANR rates in Android vitals

### Timeline for a first submission (both stores)

| Week | Work |
|---|---|
| -4 | Accounts, D-U-N-S if org, bundle IDs, signing, privacy policy |
| -3 | Beta build; recruit closed testers; start Play 14-day clock |
| -2 | Store listing assets and copy; privacy forms; reviewer account |
| -1 | Submit to App Review; fix rejections; Play production access request |
| 0 | Release (staged on Play, phased release optional on iOS) |

## 5. Rationalizations specific to stores

| Excuse | Reality |
|---|---|
| "Review takes a day, we can submit the night before launch" | First submissions get rejected for metadata, login, or privacy mismatches. Submit at least a week early. |
| "We'll wrap the website in a WebView" | Thin wrappers are rejected on iOS (minimum functionality). Ship a PWA instead, or build real native value. |
| "Tester friends will stay opted in" | One drop-out below 12 can restart the clock. Over-recruit. |
| "Same fingerprint as my debug key" | App Links verify against the Play app signing certificate. Use Play Console's fingerprint. |
