// Runs src/bridge.js (window.__JARVIS_DESKTOP__) in a fake page and checks what it sends over
// IPC and which events it delivers. The Rust side fills the placeholders the same way
// (bridge.rs init_script); keep both in step with ui/src/bridge-types.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("./src/bridge.js", import.meta.url), "utf8");
const ORIGIN = "http://127.0.0.1:7777";

function loadBridge(windowLabel = "voice") {
  const script = SOURCE.replace("__JARVIS_DAEMON_ORIGIN__", JSON.stringify(ORIGIN))
    .replace("__JARVIS_WINDOW__", JSON.stringify(windowLabel))
    .replace("__JARVIS_PLATFORM__", JSON.stringify("macos"))
    .replace("__JARVIS_APP_VERSION__", JSON.stringify("0.1.0"));
  const calls = [];
  const page = new EventTarget();
  page.location = { origin: ORIGIN };
  page.__TAURI_INTERNALS__ = {
    invoke: (cmd, args) => {
      // Copy into this realm: objects built inside the vm context fail deepStrictEqual.
      calls.push({ cmd, args: JSON.parse(JSON.stringify(args)) });
      return Promise.resolve(null);
    },
  };
  vm.runInNewContext(script, { window: page, CustomEvent, Object, String, Number, Math, Promise, Error });
  return { bridge: page.__JARVIS_DESKTOP__, calls };
}

test("submitVoiceCommand sends the text as a string", async () => {
  const { bridge, calls } = loadBridge();
  await bridge.submitVoiceCommand("open the tasks");
  assert.deepEqual(calls, [{ cmd: "desktop_submit_voice_command", args: { text: "open the tasks" } }]);
});

test("setTalkHotkey sends only what changes, as nulls for the rest", async () => {
  const { bridge, calls } = loadBridge("main");
  await bridge.setTalkHotkey({ mode: "toggle" });
  await bridge.setTalkHotkey({ enabled: false, shortcut: "F13" });
  await bridge.setTalkHotkey();
  assert.deepEqual(
    calls.map((c) => c.args),
    [
      { enabled: null, shortcut: null, mode: "toggle" },
      { enabled: false, shortcut: "F13", mode: null },
      { enabled: null, shortcut: null, mode: null },
    ],
  );
  assert.ok(calls.every((c) => c.cmd === "desktop_set_talk_hotkey"));
});

test("talk and voice-command events reach listeners until they unsubscribe", () => {
  const { bridge } = loadBridge();
  const seen = [];
  const off = bridge.on("talk", (detail) => seen.push(["talk", detail.action]));
  bridge.on("voice-command", (detail) => seen.push(["voice-command", detail.text]));
  bridge._emit("talk", { action: "start" });
  bridge._emit("voice-command", { text: "hi" });
  off();
  bridge._emit("talk", { action: "stop" });
  assert.deepEqual(seen, [
    ["talk", "start"],
    ["voice-command", "hi"],
  ]);
});

test("the bridge is frozen and knows its window", () => {
  const { bridge } = loadBridge("voice");
  assert.equal(bridge.window, "voice");
  assert.ok(Object.isFrozen(bridge));
});
