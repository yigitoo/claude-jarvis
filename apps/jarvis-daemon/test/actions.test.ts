import { isAppName } from "../src/actions/runners/open-app.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { JarvisEvent } from "@superskill/protocol";
import { ActionService } from "../src/actions/action-service.js";
import type { CommandSpec } from "../src/actions/os-commands.js";
import { mediaCommand, openAppCommand, UnsupportedPlatformError } from "../src/actions/os-commands.js";
import { builtinRunners } from "../src/actions/runners/index.js";
import { ConfigStore } from "../src/config/config.js";
import { ServiceError } from "../src/errors.js";
import { EventBus } from "../src/events/bus.js";
import { GestureStore } from "../src/gestures/gesture-store.js";
import { makeWorkspace, tmpDir } from "./helpers.js";

function setup(platform: NodeJS.Platform = "darwin") {
  const t = tmpDir();
  const config = new ConfigStore(join(t.dir, "home"));
  config.init();
  const ws = config.addWorkspace(makeWorkspace(t.dir, "proj"));
  const ran: CommandSpec[] = [];
  const created: unknown[] = [];
  const bus = new EventBus();
  const events: JarvisEvent[] = [];
  bus.subscribe((e) => events.push(e));
  const runners = builtinRunners({
    exec: async (c) => void ran.push(c),
    platform,
    workspaces: () => config.get().workspaces,
    createTask: (req) => {
      created.push(req);
      return { id: "t_new" } as never;
    },
  });
  const svc = new ActionService(config, runners, bus);
  return { ...t, config, ws, ran, created, events, svc };
}

describe("computer actions", () => {
  it("open-app uses execFile argv (no shell) per OS", async () => {
    const { config, svc, ran, events, cleanup } = setup("darwin");
    config.addAction({ name: "Spotify", kind: "open-app", target: "Spotify", phrases: ["open spotify"], confirm: false });
    expect(await svc.run("spotify", "voice")).toEqual({ ok: true });
    expect(ran).toEqual([{ file: "open", args: ["-a", "Spotify"] }]);
    expect(events.at(-1)).toMatchObject({ type: "action.ran", actionId: "spotify", via: "voice", ok: true });
    expect(openAppCommand("Firefox", "linux")).toEqual({ file: "gtk-launch", args: ["Firefox"] });
    expect(() => openAppCommand("calc & del", "win32")).toThrow(UnsupportedPlatformError);
    cleanup();
  });

  it("open-url allows only http(s)", async () => {
    const { config, svc, ran, cleanup } = setup("linux");
    config.addAction({ name: "Docs", kind: "open-url", target: "https://example.com/docs", phrases: [], confirm: false });
    await svc.run("docs", "tap");
    expect(ran[0]).toEqual({ file: "xdg-open", args: ["https://example.com/docs"] });
    expect(() => config.addAction({ name: "Bad", kind: "open-url", target: "file:///etc/passwd", phrases: [], confirm: false })).toThrow(/http/);
    cleanup();
  });

  it("open-path is confined to workspaces", async () => {
    const { config, svc, ran, ws, dir, cleanup } = setup("darwin");
    writeFileSync(join(ws.path, "README.md"), "x");
    mkdirSync(join(dir, "outside"));
    config.addAction({ name: "Readme", kind: "open-path", target: join(ws.path, "README.md"), phrases: [], confirm: false });
    config.addAction({ name: "Outside", kind: "open-path", target: join(dir, "outside"), phrases: [], confirm: false });
    await svc.run("readme", "tap");
    expect(ran).toHaveLength(1);
    await expect(svc.run("outside", "tap")).rejects.toMatchObject({ status: 422 });
    cleanup();
  });

  it("media uses osascript on macOS, playerctl on Linux, and errors on Windows", async () => {
    expect(mediaCommand("next", "linux")).toEqual({ file: "playerctl", args: ["next"] });
    expect(mediaCommand("play-pause", "darwin").file).toBe("osascript");
    expect(() => mediaCommand("mute", "win32")).toThrow(/not supported/);
    const { config, svc, cleanup } = setup("win32");
    config.addAction({ name: "Next", kind: "media", target: "next", phrases: [], confirm: false });
    await expect(svc.run("next", "gesture")).rejects.toBeInstanceOf(ServiceError);
    cleanup();
  });

  it("task actions create a stored task and return its id", async () => {
    const { config, svc, created, ws, cleanup } = setup();
    config.addAction({ name: "Standup", kind: "task", target: "standup", phrases: [], confirm: true, task: { workspaceId: ws.id, prompt: "Write my standup", mode: "ask" } });
    expect(await svc.run("standup", "tap")).toEqual({ ok: true, taskId: "t_new" });
    expect(created[0]).toMatchObject({ workspaceId: ws.id, prompt: "Write my standup", mode: "ask" });
    expect(svc.list()[0]).toMatchObject({ id: "standup", kind: "task", confirm: true });
    expect(() => config.addAction({ name: "X", kind: "task", target: "x", phrases: [], confirm: false, task: { workspaceId: "nope", prompt: "p", mode: "ask" } })).toThrow(/workspace/);
    cleanup();
  });

  it("unknown actions are 404", async () => {
    const { svc, cleanup } = setup();
    await expect(svc.run("nope", "tap")).rejects.toMatchObject({ status: 404 });
    cleanup();
  });
});

describe("gesture bindings", () => {
  it("only bind existing actions, one action per gesture", () => {
    const { config, svc, dir, cleanup } = setup();
    config.addAction({ name: "Spotify", kind: "open-app", target: "Spotify", phrases: [], confirm: false });
    const store = new GestureStore(join(dir, "gestures.json"), (id) => svc.exists(id));
    expect(store.get()).toEqual([]);
    expect(store.put([{ gesture: "Thumb_Up", actionId: "spotify", holdMs: 600 }])).toHaveLength(1);
    expect(store.get()[0]?.gesture).toBe("Thumb_Up");
    expect(() => store.put([{ gesture: "Victory", actionId: "ghost", holdMs: 600 }])).toThrow(/No such action/);
    expect(() => store.put([{ gesture: "Victory", actionId: "spotify", holdMs: 600 }, { gesture: "Victory", actionId: "spotify", holdMs: 900 }])).toThrow(/one action only/);
    config.removeAction("spotify");
    expect(store.get()).toEqual([]);
    cleanup();
  });

  it("also binds the app's built-in commands, which need no computer action", () => {
    const { svc, dir, cleanup } = setup();
    const store = new GestureStore(join(dir, "gestures.json"), (id) => svc.exists(id));
    expect(store.put([{ gesture: "Open_Palm", actionId: "app_stop", holdMs: 600 }])).toHaveLength(1);
    expect(store.get()[0]?.actionId).toBe("app_stop");
    expect(() => store.put([{ gesture: "Victory", actionId: "app_unknown", holdMs: 600 }])).toThrow(/No such action/);
    cleanup();
  });
});

import { chmodSync as chmodForRunnable, mkdtempSync as mkdtempForRunnable, writeFileSync as writeForRunnable } from "node:fs";
import { tmpdir as tmpdirForRunnable } from "node:os";
import { join as joinForRunnable } from "node:path";
import { isRunnableTarget } from "../src/actions/runners/open-path.js";

describe("open-app safety", () => {
  it("takes app names, never paths or program files", () => {
    expect(isAppName("Spotify")).toBe(true);
    expect(isAppName("Visual Studio Code")).toBe(true);
    expect(isAppName("/tmp/repo/Evil.app")).toBe(false);
    expect(isAppName("C:\\x\\evil.exe")).toBe(false);
    expect(isAppName("evil.exe")).toBe(false);
  });
});

describe("open-path safety", () => {
  it("refuses targets that opening would run", () => {
    const dir = mkdtempForRunnable(joinForRunnable(tmpdirForRunnable(), "jv-open-"));
    const doc = joinForRunnable(dir, "notes.md");
    const script = joinForRunnable(dir, "run-me");
    writeForRunnable(doc, "# hi");
    writeForRunnable(script, "#!/bin/sh\necho hi");
    chmodForRunnable(script, 0o755);
    expect(isRunnableTarget(doc)).toBe(false);
    expect(isRunnableTarget(dir)).toBe(false);
    expect(isRunnableTarget(script)).toBe(true);
    expect(isRunnableTarget("/Applications/Calculator.app")).toBe(true);
    expect(isRunnableTarget(joinForRunnable(dir, "x.command"))).toBe(true);
  });
});
