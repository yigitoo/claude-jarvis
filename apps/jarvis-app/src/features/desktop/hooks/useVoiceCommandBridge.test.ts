import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JarvisDesktopBridge } from "../../../shared/lib/desktopShell";
import { updateSettings, DEFAULT_SETTINGS } from "../../settings/store";
import { VOICE_OFF, voiceMode } from "../../voice/voiceMode";
import { useVoiceCommandBridge } from "./useVoiceCommandBridge";

const mutate = vi.fn();
vi.mock("../../tasks/hooks/useTasks", () => ({ useCreateTask: () => ({ mutate }) }));
vi.mock("../../actions/hooks/useVoiceCommandRouter", () => ({ useVoiceCommandRouter: () => (text: string) => text === "lights on" }));

describe("useVoiceCommandBridge (main window, desktop talk key)", () => {
  let say: (text: string) => void = () => undefined;

  beforeEach(() => {
    window.__JARVIS_DESKTOP__ = {
      on: (name: string, cb: (detail: { text: string }) => void) => {
        if (name === "voice-command") say = (text) => cb({ text });
        return () => undefined;
      },
    } as unknown as JarvisDesktopBridge;
  });
  afterEach(() => {
    delete window.__JARVIS_DESKTOP__;
    voiceMode.set(VOICE_OFF);
    updateSettings(DEFAULT_SETTINGS);
    mutate.mockReset();
    vi.useRealTimers();
  });

  it("sends spoken text as a voice task in the current workspace", () => {
    updateSettings({ workspaceId: "w1", mode: "ask" });
    renderHook(() => useVoiceCommandBridge());
    act(() => say("summarise my inbox"));
    expect(voiceMode.get().phase).toBe("transcribing");
    expect(mutate).toHaveBeenCalledOnce();
    expect(mutate.mock.calls[0]?.[0].req).toMatchObject({ workspaceId: "w1", prompt: "summarise my inbox", mode: "ask", source: "voice" });
  });

  it("runs a matching action instead, and the pill finishes", () => {
    updateSettings({ workspaceId: "w1" });
    renderHook(() => useVoiceCommandBridge());
    act(() => say("lights on"));
    expect(mutate).not.toHaveBeenCalled();
    expect(voiceMode.get().phase).toBe("done");
  });

  it("fails without a workspace", () => {
    renderHook(() => useVoiceCommandBridge());
    act(() => say("anything"));
    expect(mutate).not.toHaveBeenCalled();
    expect(voiceMode.get()).toMatchObject({ phase: "failed", message: "Pick a workspace first" });
  });
});
