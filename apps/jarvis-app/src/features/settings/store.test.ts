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

describe("chat text", () => {
  it("sets only the variables that differ from the default", async () => {
    const { chatTextVars } = await import("./store");
    expect(chatTextVars({ chatFont: "system", chatSize: 100, chatLeading: "normal" })).toEqual({ "--chat-font": null, "--chat-scale": null, "--chat-leading": null });
    const v = chatTextVars({ chatFont: "mono", chatSize: 120, chatLeading: "relaxed" });
    expect(v["--chat-font"]).toBe("var(--font-mono)");
    expect(v["--chat-scale"]).toBe("1.2");
    expect(v["--chat-leading"]).toBe("1.8");
  });

  it("drops chat text values it does not know", async () => {
    const { migrateSettings } = await import("./store");
    const out = migrateSettings({ version: 3, chatFont: "comic" as never, chatSize: 400, chatLeading: "wide" as never });
    expect(out).not.toHaveProperty("chatFont");
    expect(out).not.toHaveProperty("chatSize");
    expect(out).not.toHaveProperty("chatLeading");
    expect(migrateSettings({ version: 3, chatSize: 115 }).chatSize).toBe(115);
  });
});
