import { describe, expect, it } from "vitest";
import { navCommand } from "./navCommand";

describe("navCommand", () => {
  it.each([
    ["Jarvis tayarları aç.", "/settings"],
    ["ayarları aç", "/settings"],
    ["open settings", "/settings"],
    ["e-postaları göster", "/email"],
    ["zamanlanmış görevleri aç", "/scheduled"],
    ["hafızayı aç", "/settings/memory"],
    ["görevleri göster", "/"],
    ["whatsapp ı aç", null],
    ["projedeki ayar dosyasını aç ve portu 3000 yap", null],
    ["ayarlar nerede", null],
  ])("%s -> %s", (text, want) => {
    expect(navCommand(text)).toBe(want);
  });
});
