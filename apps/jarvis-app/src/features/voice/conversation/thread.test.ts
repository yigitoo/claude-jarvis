import { beforeEach, describe, expect, it } from "vitest";
import { updateSettings } from "../../settings/store";
import { finishVoiceTurn, noteHeardLanguage, rememberVoiceTurn, resetConversation, THREAD_IDLE_MS, voiceTurnRequest } from "./thread";

const T = 1_000_000;

describe("voice conversation thread", () => {
  beforeEach(() => {
    resetConversation();
    updateSettings({ voiceLang: "en-US", mode: "build" });
  });

  it("leaves typed requests alone", () => {
    const req = { workspaceId: "ws_1", prompt: "What changed?", mode: "build" as const, source: "text" as const };
    expect(voiceTurnRequest(req, T)).toBe(req);
  });

  it("sends every voice turn in Full when the user chose Full, even a misheard request", () => {
    updateSettings({ mode: "full" });
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "OpenYouTube on the PC", mode: "full", source: "voice" }, T).mode).toBe("full");
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Naber?", mode: "ask", source: "voice" }, T).mode).toBe("full");
    updateSettings({ mode: "build" });
  });

  it("asks (read-only) unless the words ask for work, then uses the chosen mode", () => {
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "What changed yesterday?", mode: "build", source: "voice" }, T).mode).toBe("ask");
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Fix the flaky test", mode: "build", source: "voice" }, T).mode).toBe("build");
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Fix the flaky test", mode: "plan", source: "voice" }, T).mode).toBe("plan");
    // A follow-up to an ask turn: work uses the mode chosen in Settings, which may itself be "ask".
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Fix the flaky test", mode: "ask", source: "voice" }, T).mode).toBe("build");
    updateSettings({ mode: "ask" });
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Fix the flaky test", mode: "ask", source: "voice" }, T).mode).toBe("ask");
  });

  it("continues the previous turn in the same workspace, until a long pause", () => {
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "Hi", source: "voice" }, T).continueTaskId).toBeUndefined();
    rememberVoiceTurn({ id: "t_a", workspaceId: "ws_1" }, T);
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "And then?", source: "voice" }, T + 1000).continueTaskId).toBe("t_a");
    expect(voiceTurnRequest({ workspaceId: "ws_2", prompt: "And then?", source: "voice" }, T + 1000).continueTaskId).toBeUndefined();
    // The answer arriving refreshes the thread.
    finishVoiceTurn("t_a", T + 60_000);
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "More", source: "voice" }, T + 60_000 + THREAD_IDLE_MS - 1).continueTaskId).toBe("t_a");
    expect(voiceTurnRequest({ workspaceId: "ws_1", prompt: "More", source: "voice" }, T + 60_000 + THREAD_IDLE_MS + 1).continueTaskId).toBeUndefined();
  });

  it("an explicit follow-up keeps its own continueTaskId; a confirmation in a thread is work", () => {
    rememberVoiceTurn({ id: "t_a", workspaceId: "ws_1" }, T);
    const req = voiceTurnRequest({ workspaceId: "ws_1", prompt: "evet, yap", mode: "build", source: "voice", continueTaskId: "t_x" }, T + 5);
    expect(req).toMatchObject({ continueTaskId: "t_x", mode: "build" });
  });

  it("remembers the heard language for the reply, once per turn", () => {
    noteHeardLanguage("tr");
    rememberVoiceTurn({ id: "t_tr", workspaceId: "ws_1" }, T);
    rememberVoiceTurn({ id: "t_en", workspaceId: "ws_1" }, T);
    expect(finishVoiceTurn("t_tr")).toBe("tr-TR");
    expect(finishVoiceTurn("t_en")).toBe("en-US");
    expect(finishVoiceTurn("t_en")).toBeNull();
  });
});

describe("HUD session", () => {
  it("keeps typed and spoken requests in one chat until the HUD closes, however long the pause", async () => {
    const { openHudSession, noteCreatedTurn, voiceTurnRequest: turn, resetConversation: reset } = await import("./thread");
    reset();
    const close = openHudSession();
    const first = turn({ workspaceId: "w", prompt: "whatsapp ı aç", source: "text" as const });
    expect(first.continueTaskId).toBeUndefined();
    noteCreatedTurn({ id: "t_1", workspaceId: "w" });
    expect(turn({ workspaceId: "w", prompt: "w", source: "text" as const }).continueTaskId).toBe("t_1");
    noteCreatedTurn({ id: "t_2", workspaceId: "w" });
    expect(turn({ workspaceId: "w", prompt: "saat kaç", source: "voice" as const }, Date.now() + 60 * 60_000).continueTaskId).toBe("t_2");
    // Another chat opened on purpose stays that chat.
    expect(turn({ workspaceId: "w", prompt: "x", source: "text" as const, continueTaskId: "t_9" }).continueTaskId).toBe("t_9");
    close();
    expect(turn({ workspaceId: "w", prompt: "yeni", source: "text" as const }).continueTaskId).toBeUndefined();
  });
});
