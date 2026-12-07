import { describe, expect, it } from "vitest";
import { ACCENTS, DEFAULT_SETTINGS, editorThemePatch, isAccent, migrateSettings } from "./store";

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

describe("editor themes", () => {
  it("keeps the Jarvis look until one is chosen", () => {
    expect(DEFAULT_SETTINGS.editorTheme).toBe("jarvis");
  });

  it("keeps a known theme and auto, drops unknown ones", () => {
    expect(migrateSettings({ editorTheme: "gruvbox-dark" }).editorTheme).toBe("gruvbox-dark");
    expect(migrateSettings({ editorTheme: "auto" }).editorTheme).toBe("auto");
    expect(migrateSettings({ editorTheme: "monokai" as never }).editorTheme).toBeUndefined();
    expect(migrateSettings({ editorThemeDark: "nope" as never }).editorThemeDark).toBeUndefined();
  });

  it("pins the new Hub once for people who saved their sidebar before it existed", () => {
    expect(migrateSettings({ pinnedNav: ["/projects"] }).pinnedNav).toEqual(["/projects", "/hub", "/library"]);
    // Unpinned after v4: it stays unpinned.
    expect(migrateSettings({ pinnedNav: ["/projects"], version: 4 }).pinnedNav).toEqual(["/projects", "/library"]);
  });

  it("pins the new Library once; unpinning it afterwards sticks", () => {
    expect(migrateSettings({ pinnedNav: ["/hub"], version: 4 }).pinnedNav).toEqual(["/hub", "/library"]);
    expect(migrateSettings({ pinnedNav: ["/hub"], version: 5 }).pinnedNav).toEqual(["/hub"]);
  });
});

describe("editor theme picks set the app mode", () => {
  it("turns the app light for a light theme and dark for a dark one", () => {
    for (const id of ["gruvbox-light", "vscode-light", "solarized-light", "github-light"] as const) expect(editorThemePatch(id)).toEqual({ editorTheme: id, theme: "light" });
    for (const id of ["gruvbox-dark", "vscode-dark", "one-dark", "dracula", "nord", "tokyo-night", "solarized-dark", "github-dark"] as const) expect(editorThemePatch(id)).toEqual({ editorTheme: id, theme: "dark" });
  });

  it("leaves the app mode alone for Auto and Jarvis", () => {
    expect(editorThemePatch("auto")).toEqual({ editorTheme: "auto" });
    expect(editorThemePatch("jarvis")).toEqual({ editorTheme: "jarvis" });
  });
});
