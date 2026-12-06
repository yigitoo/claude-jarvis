// window.__JARVIS_DESKTOP__ - injected by the Jarvis desktop app into daemon-origin pages only.
// Contract: apps/jarvis-desktop/ui/src/bridge-types.ts (keep both in sync). Placeholders are
// replaced with JSON literals by bridge.rs before injection.
(function () {
  "use strict";
  var DAEMON_ORIGIN = __JARVIS_DAEMON_ORIGIN__;
  if (window.location.origin !== DAEMON_ORIGIN || window.__JARVIS_DESKTOP__) return;

  var EVENT_PREFIX = "jarvis-desktop:";
  var WINDOW = __JARVIS_WINDOW__;

  function invoke(cmd, args) {
    var internals = window.__TAURI_INTERNALS__;
    if (!internals) return Promise.reject(new Error("Jarvis desktop IPC unavailable"));
    return internals.invoke(cmd, args || {});
  }

  var bridge = {
    version: 1,
    platform: __JARVIS_PLATFORM__,
    window: WINDOW,
    appVersion: __JARVIS_APP_VERSION__,
    notify: function (n) {
      return invoke("desktop_notify", { title: String(n.title), body: n.body == null ? null : String(n.body) });
    },
    setPendingApprovals: function (count) {
      return invoke("desktop_set_pending_approvals", { count: Math.max(0, Math.floor(Number(count) || 0)) });
    },
    hideHud: function () { return invoke("desktop_hide_hud"); },
    showOrb: function () { return invoke("desktop_show_orb"); },
    hideOrb: function (back) { return invoke("desktop_hide_orb", { back: back === true }); },
    showOnboarding: function () { return invoke("desktop_show_onboarding"); },
    showMain: function (path) { return invoke("desktop_show_main", { path: path == null ? null : String(path) }); },
    getState: function () { return invoke("desktop_state"); },
    setVoiceState: function (state) { return invoke("desktop_set_voice_state", { voiceState: String(state) }); },
    submitVoiceCommand: function (text) { return invoke("desktop_submit_voice_command", { text: String(text) }); },
    setTalkHotkey: function (change) {
      var c = change || {};
      return invoke("desktop_set_talk_hotkey", {
        enabled: typeof c.enabled === "boolean" ? c.enabled : null,
        shortcut: c.shortcut == null ? null : String(c.shortcut),
        mode: c.mode == null ? null : String(c.mode),
      });
    },
    on: function (name, callback) {
      var listener = function (e) { callback(e.detail); };
      window.addEventListener(EVENT_PREFIX + name, listener);
      return function () { window.removeEventListener(EVENT_PREFIX + name, listener); };
    },
  };

  Object.defineProperty(bridge, "_emit", {
    enumerable: false,
    value: function (name, detail) {
      window.dispatchEvent(new CustomEvent(EVENT_PREFIX + name, { detail: detail }));
    },
  });

  Object.defineProperty(window, "__JARVIS_DESKTOP__", { value: Object.freeze(bridge), configurable: false });

  if (WINDOW === "hud") {
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !e.defaultPrevented) bridge.hideHud();
    });
  }
})();
