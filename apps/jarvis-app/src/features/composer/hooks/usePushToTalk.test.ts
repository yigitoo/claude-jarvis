import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { MouseEvent, PointerEvent } from "react";
import type { Dictation, MicState } from "../../voice/useDictation";
import { usePushToTalk } from "./usePushToTalk";

const mic = vi.hoisted(() => ({ state: "idle" as MicState, start: vi.fn(), stop: vi.fn() }));
vi.mock("../../voice/useDictation", () => ({
  useDictation: (): Dictation => ({ state: mic.state, interim: "", error: null, start: mic.start, stop: mic.stop }),
}));

const capture = vi.fn();
const down = (pointerType: string) => ({ button: 0, pointerType, pointerId: 7, currentTarget: { setPointerCapture: capture } }) as unknown as PointerEvent;
const click = (pointerType: string, detail: number) => ({ detail, nativeEvent: { pointerType } }) as unknown as MouseEvent;

describe("usePushToTalk", () => {
  let now = 0;
  beforeEach(() => {
    mic.state = "idle";
    capture.mockReset();
    mic.start.mockReset().mockImplementation(() => (mic.state = "listening"));
    mic.stop.mockReset().mockImplementation(() => (mic.state = "transcribing"));
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => vi.restoreAllMocks());

  // Found in a real Chromium run against the real daemon (docs/jarvis/e2e-real-run-2026-12-04.md):
  // with a mouse, holding Dictate did nothing and letting go started listening.
  it.each(["mouse", "touch", "pen"])("%s: holding the button listens, letting go sends, and the trailing click is ignored", (type) => {
    const { result, rerender } = renderHook(() => usePushToTalk("tr-TR", () => undefined));
    now = 1000;
    act(() => result.current.handlers.onPointerDown(down(type)));
    expect(mic.start).toHaveBeenCalledTimes(1);
    // The release must reach this button even if the layout moves it from under a held mouse.
    expect(capture).toHaveBeenCalledWith(7);
    rerender();
    expect(result.current.listening).toBe(true);

    now = 8000;
    act(() => result.current.handlers.onPointerUp());
    act(() => result.current.handlers.onClick(click(type, 1)));
    expect(mic.stop).toHaveBeenCalledTimes(1);
    expect(mic.start).toHaveBeenCalledTimes(1);
  });

  it("reports a hold while the pointer is down, so the hint can say that letting go sends", () => {
    const { result, rerender } = renderHook(() => usePushToTalk("en-US", () => undefined));
    now = 1000;
    act(() => result.current.handlers.onPointerDown(down("touch")));
    rerender();
    expect(result.current.holding).toBe(true);
    now = 1100;
    act(() => result.current.handlers.onPointerUp());
    rerender();
    // A short tap left it listening as a toggle: not a hold any more.
    expect(result.current.listening).toBe(true);
    expect(result.current.holding).toBe(false);
  });

  it("a short mouse press toggles: the first tap starts, the second tap stops", () => {
    const { result, rerender } = renderHook(() => usePushToTalk("en-US", () => undefined));
    now = 1000;
    act(() => result.current.handlers.onPointerDown(down("mouse")));
    now = 1100;
    act(() => result.current.handlers.onPointerUp());
    act(() => result.current.handlers.onClick(click("mouse", 1)));
    rerender();
    expect(mic.start).toHaveBeenCalledTimes(1);
    expect(mic.stop).not.toHaveBeenCalled();
    expect(result.current.listening).toBe(true);

    now = 3000;
    act(() => result.current.handlers.onPointerDown(down("mouse")));
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it("a click without a pointerType right after a pointer press (older Safari) is not a second toggle", () => {
    const { result } = renderHook(() => usePushToTalk("en-US", () => undefined));
    now = 1000;
    act(() => result.current.handlers.onPointerDown(down("mouse")));
    now = 1100;
    act(() => result.current.handlers.onPointerUp());
    act(() => result.current.handlers.onClick(click(undefined as unknown as string, 1)));
    expect(mic.start).toHaveBeenCalledTimes(1);
    expect(mic.stop).not.toHaveBeenCalled();
  });

  it("keyboard activation (a click with no pointer) toggles", () => {
    const { result, rerender } = renderHook(() => usePushToTalk("en-US", () => undefined));
    act(() => result.current.handlers.onClick(click("", 0)));
    expect(mic.start).toHaveBeenCalledTimes(1);
    rerender();
    act(() => result.current.handlers.onClick(click("", 0)));
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it("ignores the secondary mouse button", () => {
    const { result } = renderHook(() => usePushToTalk("en-US", () => undefined));
    act(() => result.current.handlers.onPointerDown({ button: 2, pointerType: "mouse" } as unknown as PointerEvent));
    expect(mic.start).not.toHaveBeenCalled();
  });
});
