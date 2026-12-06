import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { JarvisEvent } from "@superskill/protocol";
import { task } from "../../../test/fixtures";
import { updateSettings } from "../../settings/store";
import { speaker } from "../tts/speaker";
import { replyHandler, resetSpokenReplies } from "./replyHandler";
import { noteHeardLanguage, rememberVoiceTurn, resetConversation } from "./thread";

vi.mock("../tts/speaker", () => ({ speaker: { speak: vi.fn(async () => "browser"), cancel: vi.fn(), speaking: false } }));

const ctx = { qc: new QueryClient(), deviceId: "dev_1" };
const RESULT = [
  "Tests pass on **main**. The flaky one was a [timer](https://example.com/x) in `wakeWord.ts`.",
  "",
  "```ts",
  "const x = 1;",
  "```",
  "- Two files changed.",
  "",
  "## Digest",
  "Long details nobody wants read aloud.",
].join("\n");

const finished = (overrides: Parameters<typeof task>[0] = {}): JarvisEvent => ({ seq: 1, at: new Date().toISOString(), type: "task.updated", task: task({ status: "succeeded", result: RESULT, ...overrides }) });

describe("replyHandler", () => {
  beforeEach(() => {
    vi.mocked(speaker.speak).mockClear();
    resetConversation();
    resetSpokenReplies();
    updateSettings({ speakResults: false, voiceLang: "en-US" });
  });

  it("speaks the speakable part of a voice turn's result: the summary, without markdown, links or code", () => {
    noteHeardLanguage("tr");
    rememberVoiceTurn({ id: "t_1", workspaceId: "ws_1" });
    replyHandler(finished(), ctx);
    expect(speaker.speak).toHaveBeenCalledTimes(1);
    const [text, lang] = vi.mocked(speaker.speak).mock.calls[0]!;
    expect(text).toBe("Tests pass on main. The flaky one was a timer in wakeWord.ts.\nTwo files changed.");
    expect(text).not.toMatch(/Digest|const x|https?:/);
    expect(lang).toBe("tr-TR");
  });

  it("says nothing for a failed voice turn, or a result with nothing speakable", () => {
    rememberVoiceTurn({ id: "t_1", workspaceId: "ws_1" });
    replyHandler(finished({ status: "failed", result: null }), ctx);
    rememberVoiceTurn({ id: "t_2", workspaceId: "ws_1" });
    replyHandler(finished({ id: "t_2", result: "## Only a digest\nDetails." }), ctx);
    expect(speaker.speak).not.toHaveBeenCalled();
  });

  it("reads typed replies only with 'Read typed replies aloud', and only this device's", () => {
    replyHandler(finished(), ctx);
    expect(speaker.speak).not.toHaveBeenCalled();
    updateSettings({ speakResults: true });
    replyHandler(finished({ createdBy: "dev_other" }), ctx);
    expect(speaker.speak).not.toHaveBeenCalled();
    replyHandler(finished(), ctx);
    expect(speaker.speak).toHaveBeenCalledWith(expect.stringContaining("Tests pass"), "en-US");
  });

  it("ignores replayed history", () => {
    rememberVoiceTurn({ id: "t_1", workspaceId: "ws_1" });
    replyHandler({ ...finished(), at: "2020-01-01T00:00:00Z" }, ctx);
    expect(speaker.speak).not.toHaveBeenCalled();
  });

  it("reads a reply once, however often the finished task is published again", () => {
    updateSettings({ speakResults: true });
    rememberVoiceTurn({ id: "t_1", workspaceId: "ws_1" });
    replyHandler(finished(), ctx);
    // Renamed, pinned, archived, or replayed after a reconnect: still the same reply.
    replyHandler(finished({ title: "Renamed" }), ctx);
    replyHandler(finished({ pinned: true }), ctx);
    expect(speaker.speak).toHaveBeenCalledTimes(1);
  });
});
