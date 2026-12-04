import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { JarvisDesktopBridge } from "../../shared/lib/desktopShell";
import { approval, at, event, task, T0 } from "../../test/fixtures";
import { desktopNotifyHandler } from "./notifyHandler";

const ctx = { qc: new QueryClient(), deviceId: "dev_1" };

function installBridge(windowName: JarvisDesktopBridge["window"] = "main") {
  const notify = vi.fn(() => Promise.resolve());
  window.__JARVIS_DESKTOP__ = { window: windowName, notify } as unknown as JarvisDesktopBridge;
  return notify;
}

describe("desktopNotifyHandler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    delete window.__JARVIS_DESKTOP__;
    vi.useRealTimers();
  });

  it("notifies for a new approval", () => {
    const notify = installBridge();
    desktopNotifyHandler(event({ type: "approval.requested", approval: approval({ risk: "high" }) }), ctx);
    expect(notify).toHaveBeenCalledWith({ title: "Approval needed · High risk", body: "Run: npm install zod" });
  });

  it("notifies once per finished task, with the result as plain text", () => {
    const notify = installBridge();
    const done = event({ type: "task.updated", task: task({ id: "t_done", status: "succeeded", title: "Report", result: "**All** good" }) });
    desktopNotifyHandler(done, ctx);
    desktopNotifyHandler(done, ctx);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith({ title: "Done: Report", body: "All good" });
  });

  it("stays quiet for running tasks, replayed events and the HUD window", () => {
    const main = installBridge();
    desktopNotifyHandler(event({ type: "task.updated", task: task({ status: "running" }) }), ctx);
    desktopNotifyHandler(event({ type: "approval.requested", approval: approval(), at: at(-3_600_000) }), ctx);
    expect(main).not.toHaveBeenCalled();
    const hud = installBridge("hud");
    desktopNotifyHandler(event({ type: "approval.requested", approval: approval() }), ctx);
    expect(hud).not.toHaveBeenCalled();
  });

  it("does nothing outside the desktop app", () => {
    expect(() => desktopNotifyHandler(event({ type: "approval.requested", approval: approval() }), ctx)).not.toThrow();
  });
});
