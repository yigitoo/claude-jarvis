import { describe, expect, it } from "vitest";
import { captionAt, captionPages } from "./captions";

describe("HUD captions", () => {
  const s = ["Teşekkürler Yiğit.", "Ama hâlâ soru modundayım, bu yüzden YouTube'u açamıyorum.", "Telefondan tam moda geçip tekrar iste, hemen açarım.", "Bir de takvimin boş."];
  it("packs sentences into pages of about two lines", () => {
    expect(captionPages(s, 140)).toEqual([[0, 1, 2], [3]]);
    expect(captionPages(s, 80)).toEqual([[0, 1], [2, 3]]);
  });
  it("shows the page of the sentence being spoken", () => {
    expect(captionAt(s, 3, 80)).toBe("Telefondan tam moda geçip tekrar iste, hemen açarım. Bir de takvimin boş.");
    expect(captionAt(s, 0, 80)).toBe("Teşekkürler Yiğit. Ama hâlâ soru modundayım, bu yüzden YouTube'u açamıyorum.");
  });
  it("gives a long sentence its own page", () => {
    expect(captionPages(["a".repeat(200), "b"], 150)).toEqual([[0], [1]]);
  });
});
