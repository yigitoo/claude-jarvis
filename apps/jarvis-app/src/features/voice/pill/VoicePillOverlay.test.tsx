import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchVoice, onVoiceStop, VOICE_OFF, voiceMode } from "../voiceMode";
import { VoicePillOverlay } from "./VoicePillOverlay";

const noMatch = (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined });

describe("VoicePillOverlay", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", noMatch);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    voiceMode.set(VOICE_OFF);
    delete window.__JARVIS_DESKTOP__;
  });

  it("shows while voice mode is on and stops it when tapped", async () => {
    const stopped = vi.fn();
    const off = onVoiceStop(stopped);
    render(<VoicePillOverlay />);
    expect(screen.queryByRole("button")).toBeNull();

    act(() => dispatchVoice({ type: "listen-start" }));
    await userEvent.click(screen.getByRole("button", { name: /listening/ }));
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button")).toBeNull();

    act(() => dispatchVoice({ type: "submitted", taskId: "t1" }));
    expect(screen.getByRole("button", { name: /working/ })).toBeInTheDocument();
    off();
  });

  it("leaves the pill to the desktop app when it can show one", () => {
    window.__JARVIS_DESKTOP__ = { setVoiceState: () => Promise.resolve() } as unknown as NonNullable<Window["__JARVIS_DESKTOP__"]>;
    render(<VoicePillOverlay />);
    act(() => dispatchVoice({ type: "listen-start" }));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
