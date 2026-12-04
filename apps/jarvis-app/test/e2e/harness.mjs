// Shared Playwright harness: starts the mock daemon serving the built app and opens browser contexts.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
// Playwright is preinstalled globally in CI images here; fall back to a local install.
export const { chromium, devices } = (() => {
  try {
    return require("playwright");
  } catch {
    return require("/opt/node-tools/node_modules/playwright");
  }
})();

export const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DEV_TOKEN = "mock-device-token-0000000000000000000000";
export const PAIR_CODE = "K7Q4M2XP";

export async function startMock(port = 7790 + Math.floor(Math.random() * 100)) {
  const child = spawn(process.execPath, ["test/mock/server.ts", "--port", String(port), "--static", "dist"], {
    cwd: APP_DIR,
    env: { ...process.env, MOCK_STEP_MS: process.env.MOCK_STEP_MS ?? "60" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => String(d).includes("mock jarvis daemon") && resolve());
    child.on("exit", (code) => reject(new Error(`mock exited ${code}`)));
  });
  return { baseUrl: `http://127.0.0.1:${port}`, stop: () => child.kill() };
}

/** A browser context that is already paired (credential in localStorage). */
export async function pairedContext(browser, options = {}, settings = {}) {
  const ctx = await browser.newContext({ ...options, reducedMotion: "reduce" });
  await ctx.addInitScript(
    ([token, s]) => {
      localStorage.setItem("jarvis.device", JSON.stringify({ token, deviceId: "dev_phone", computerName: "Studio Mac", pairedAt: "2026-11-25T10:00:00Z" }));
      localStorage.setItem("jarvis.settings", JSON.stringify({ workspaceId: "ws_jarvis", ...s }));
    },
    [DEV_TOKEN, settings],
  );
  return ctx;
}

/**
 * Stand-in for apps/jarvis-desktop's injected bridge (contract: bridge-types.ts there).
 * Calls are recorded on window.__bridgeCalls so tests can assert on them.
 */
export async function withDesktopBridge(ctx, windowName = "main", state = {}) {
  await ctx.addInitScript(([win, extraState]) => {
    const calls = [];
    window.__bridgeCalls = calls;
    const record = (name) => (...args) => {
      calls.push([name, ...args]);
      return Promise.resolve();
    };
    window.__JARVIS_DESKTOP__ = {
      version: 1,
      platform: "macos",
      window: win,
      appVersion: "0.1.0",
      notify: record("notify"),
      setPendingApprovals: record("setPendingApprovals"),
      hideHud: record("hideHud"),
      showMain: record("showMain"),
      setVoiceState: record("setVoiceState"),
      getState: () => Promise.resolve({ listeningPaused: false, pendingApprovals: 0, voiceState: "off", ...extraState }),
      on: (name, cb) => {
        const listener = (e) => cb(e.detail);
        window.addEventListener(`jarvis-desktop:${name}`, listener);
        return () => window.removeEventListener(`jarvis-desktop:${name}`, listener);
      },
    };
  }, [windowName, state]);
  return ctx;
}
