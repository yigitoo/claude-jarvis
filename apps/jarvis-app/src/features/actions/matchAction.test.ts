import { describe, expect, it } from "vitest";
import type { Action } from "@superskill/protocol";
import { matchAction } from "./matchAction";

const spotify: Action = { id: "act_spotify", name: "Spotify", kind: "open-app", target: "Spotify", phrases: ["open spotify", "spotify'ı aç"], confirm: false };
const standup: Action = { id: "act_standup", name: "Standup report", kind: "task", target: "standup", phrases: [], confirm: true };

describe("matchAction", () => {
  it("matches phrases case- and Turkish-diacritic-insensitively", () => {
    expect(matchAction([spotify], "Open Spotify")).toBe(spotify);
    expect(matchAction([spotify], "SPOTIFYI AC")).toBe(spotify);
    expect(matchAction([spotify], "spotify ı aç.")).toBe(spotify);
  });

  it("falls back to the action name", () => {
    expect(matchAction([spotify, standup], "standup report")).toBe(standup);
  });

  it("never matches a prompt that only mentions the phrase", () => {
    expect(matchAction([spotify], "why does open spotify crash on login")).toBeNull();
    expect(matchAction([spotify], "   ")).toBeNull();
  });
});
