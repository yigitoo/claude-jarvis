import { describe, expect, it } from "vitest";
import type { TtsStatus } from "@superskill/protocol";
import { ApiError } from "../../../shared/api/errors";
import { chooseReplyRoute, isDaemonDown, replyLanguage, textLanguage } from "./route";

const kokoro: TtsStatus = { provider: "kokoro-mlx", ready: true, engine: "kokoro-mlx", state: "ready", voice: "bm_george", speed: 1, languages: ["en", "en-GB", "es"], voices: ["bm_george"] };
const browserProvider: TtsStatus = { ...kokoro, provider: "browser", ready: false, engine: null, state: "disabled", languages: [], voices: [] };

describe("chooseReplyRoute", () => {
  it("speaks Turkish with speechSynthesis even when Kokoro is ready", () => {
    expect(chooseReplyRoute("kokoro", kokoro, "tr-TR")).toBe("browser");
    expect(chooseReplyRoute("kokoro", kokoro, "tr")).toBe("browser");
  });

  it("uses the daemon for English when Kokoro is ready and chosen", () => {
    expect(chooseReplyRoute("kokoro", kokoro, "en-US")).toBe("kokoro");
    expect(chooseReplyRoute("kokoro", kokoro, "en-GB")).toBe("kokoro");
  });

  it("uses speechSynthesis when Kokoro isn't chosen, isn't ready, or can't be asked", () => {
    expect(chooseReplyRoute("browser", kokoro, "en-US")).toBe("browser");
    expect(chooseReplyRoute("kokoro", browserProvider, "en-US")).toBe("browser");
    expect(chooseReplyRoute("kokoro", { ...kokoro, ready: false }, "en-US")).toBe("browser");
    expect(chooseReplyRoute("kokoro", null, "en-US")).toBe("browser");
  });

  it("stays silent when off", () => {
    expect(chooseReplyRoute("off", kokoro, "en-US")).toBe("off");
  });
});

describe("isDaemonDown", () => {
  it("treats 503, 422 and an unreachable computer as down for the whole reply, 502 as one sentence", () => {
    expect(isDaemonDown(new ApiError("http", "x", 503))).toBe(true);
    expect(isDaemonDown(new ApiError("http", "x", 422))).toBe(true);
    expect(isDaemonDown(new ApiError("network", "x"))).toBe(true);
    expect(isDaemonDown(new ApiError("http", "x", 502))).toBe(false);
    expect(isDaemonDown(new Error("decode"))).toBe(false);
  });
});

describe("replyLanguage", () => {
  it("answers in the language the question was heard in, keeping the app's region", () => {
    expect(replyLanguage("tr", "tr-TR")).toBe("tr-TR");
    expect(replyLanguage("tr", "en-US")).toBe("tr-TR");
    expect(replyLanguage("en", "tr-TR")).toBe("en-US");
    expect(replyLanguage(null, "tr-TR")).toBe("tr-TR");
    expect(replyLanguage("auto", "en-GB")).toBe("en-GB");
  });
});

describe("textLanguage", () => {
  it("hears a Turkish reply as Turkish even when the app speaks English", () => {
    expect(textLanguage("Takvimi aynı artefaktın içinde yeniden yaptım, Yiğit, şimdi sürüm 2 açık.", "en-GB")).toBe("tr-TR");
    expect(textLanguage("Bunu tam anlayamadım; ses tanıma galiba sözlerini bozdu.", "en-US")).toBe("tr-TR");
  });
  it("hears an English reply as English when the app speaks Turkish", () => {
    expect(textLanguage("I rebuilt the calendar in the same artifact, and it is open now. You can check it.", "tr-TR")).toBe("en-US");
  });
  it("keeps the asked language (and its region) when the text agrees or is unclear", () => {
    expect(textLanguage("Şimdi bu çok daha iyi oldu.", "tr-TR")).toBe("tr-TR");
    expect(textLanguage("The build is green and you can ship it.", "en-GB")).toBe("en-GB");
    expect(textLanguage("OK", "en-GB")).toBe("en-GB");
  });
});

describe("textLanguage with names", () => {
  it("doesn't switch an English reply to Turkish for the name Yiğit", () => {
    expect(textLanguage("Sure Yiğit, the build is green and you can ship it now.", "en-GB")).toBe("en-GB");
  });
});
