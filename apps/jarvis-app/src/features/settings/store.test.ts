import { describe, expect, it } from "vitest";
import { ACCENTS, DEFAULT_SETTINGS, isAccent, migrateSettings } from "./store";

describe("settings", () => {
  it("speaks with Jarvis's own voice by default", () => {
    expect(DEFAULT_SETTINGS.speakReplies).toBe("kokoro");
  });

  it("moves the old browser-voice default to Kokoro once", () => {
    expect(migrateSettings({ speakReplies: "browser" }).speakReplies).toBe("kokoro");
    expect(migrateSettings({ speakReplies: "off" }).speakReplies).toBe("off");
  });

  it("keeps a browser voice chosen after the change", () => {
    expect(migrateSettings({ speakReplies: "browser", version: 2 }).speakReplies).toBe("browser");
  });
});

describe("accent themes", () => {
  it("defaults to Ember", () => {
    expect(DEFAULT_SETTINGS.accent).toBe("ember");
  });

  it("gives settings from before accents Ember", () => {
    expect(migrateSettings({ theme: "dark", version: 2 }).accent).toBe("ember");
    expect(migrateSettings({}).accent).toBe("ember");
  });

  it("keeps a chosen accent", () => {
    expect(migrateSettings({ accent: "violet", version: 3 }).accent).toBe("violet");
  });

  it("falls back to Ember for an accent it doesn't know", () => {
    expect(migrateSettings({ accent: "neon" as never, version: 3 }).accent).toBe("ember");
  });

  it("knows every accent the stylesheet themes", () => {
    for (const a of ACCENTS) expect(isAccent(a)).toBe(true);
    expect(isAccent("neon")).toBe(false);
  });
});
