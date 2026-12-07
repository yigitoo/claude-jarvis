import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { ApiError } from "../../../shared/api";
import { useComposer, type ComposerSubmit } from "./useComposer";
import { notifyReconnected } from "../../live/reconnected";

function setup(submit: ComposerSubmit, routeVoice?: (t: string) => boolean) {
  return renderHook(() => useComposer({ submit, routeVoice }));
}

describe("useComposer", () => {
  it("retries an unchanged draft with the same Idempotency-Key, and uses a new one once edited", async () => {
    const submit = vi.fn<ComposerSubmit>().mockRejectedValue(new ApiError("network", "offline"));
    const { result } = setup(submit);
    act(() => result.current.edit("Deploy"));
    await act(() => result.current.send());
    await act(() => result.current.send());
    const [first, second] = submit.mock.calls.map(([, key]) => key);
    expect(first).toBe(second);
    expect(result.current.error).toMatch(/Kept as a draft/);
    expect(result.current.text).toBe("Deploy");

    act(() => result.current.edit("Deploy to staging"));
    await act(() => result.current.send());
    expect(submit.mock.calls[2]?.[1]).not.toBe(first);
  });

  it("keeps an unsent message as a draft and sends it by itself when the hub is back", async () => {
    const submit = vi.fn<ComposerSubmit>().mockRejectedValueOnce(new ApiError("network", "offline")).mockResolvedValue(undefined);
    const { result } = setup(submit);
    act(() => result.current.edit("Ship it"));
    await act(() => result.current.send());
    expect(result.current.text).toBe("Ship it");
    await act(async () => notifyReconnected());
    expect(submit).toHaveBeenCalledTimes(2);
    // Same message, same key: the hub can't start it twice.
    expect(submit.mock.calls[1]?.[1]).toBe(submit.mock.calls[0]?.[1]);
    expect(result.current.text).toBe("");
    // Nothing left waiting.
    await act(async () => notifyReconnected());
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("clears the draft after a successful send and marks voice input", async () => {
    const submit = vi.fn<ComposerSubmit>().mockResolvedValue(undefined);
    const { result } = setup(submit);
    act(() => result.current.addSpoken("open the repo"));
    await act(() => result.current.send());
    expect(submit).toHaveBeenCalledWith({ prompt: "open the repo", source: "voice", attachments: undefined }, expect.any(String));
    expect(result.current.text).toBe("");
  });

  it("routes a spoken action phrase on an empty draft instead of typing it", () => {
    const { result } = setup(vi.fn<ComposerSubmit>(), (t) => t === "spotify");
    act(() => result.current.addSpoken("spotify"));
    expect(result.current.text).toBe("");
  });

  it("sends the Library files picked for the message, and keeps them for the retry", async () => {
    const submit = vi.fn<ComposerSubmit>().mockRejectedValueOnce(new ApiError("network", "offline")).mockResolvedValue(undefined);
    const { result } = setup(submit);
    act(() => result.current.edit("Summarize these"));
    await act(() => result.current.send(undefined, undefined, ["lib_a", "lib_b"]));
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ prompt: "Summarize these", libraryFileIds: ["lib_a", "lib_b"] });
    await act(async () => notifyReconnected());
    expect(submit.mock.calls[1]?.[0]).toMatchObject({ libraryFileIds: ["lib_a", "lib_b"] });
  });
});

