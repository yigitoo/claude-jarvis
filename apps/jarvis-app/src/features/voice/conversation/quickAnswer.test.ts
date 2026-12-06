import { describe, expect, it } from "vitest";
import { quickAnswer, quickIntent } from "./quickAnswer";

const weather = { place: "Istanbul", temperatureC: 4.4, code: 2, summary: "Partly cloudy", isDay: true, at: "2026-12-06T07:00:00Z" };

describe("quick answers", () => {
  it("knows short questions about the time, the date and the weather", () => {
    expect(quickIntent("Jarvis, saat kaç?")).toBe("time");
    expect(quickIntent("bugün ayın kaçı")).toBe("date");
    expect(quickIntent("Hava nasıl")).toBe("weather");
    expect(quickIntent("what's the weather like")).toBe("weather");
  });
  it("leaves real requests alone", () => {
    expect(quickIntent("hava durumu uygulaması için bir React bileşeni yaz ve testlerini ekle")).toBeNull();
    expect(quickIntent("YouTube'u aç")).toBeNull();
  });
  it("answers in the language it was asked in", () => {
    const now = new Date(2026, 11, 6, 8, 5);
    expect(quickAnswer("time", true, now, null)).toBe("Saat 08:05.");
    expect(quickAnswer("date", true, now, null)).toMatch(/^Bugün 6 Aralık Pazar\.$/);
    expect(quickAnswer("weather", true, now, weather)).toBe("İstanbul'da hava parçalı bulutlu, 4 derece.");
    expect(quickAnswer("weather", false, now, weather)).toBe("It's 4 degrees and partly cloudy in Istanbul.");
    expect(quickAnswer("weather", true, now, null)).toMatch(/ulaşamıyorum/);
  });
});

describe("quickIntent casing", () => {
  it("keeps English questions English", () => {
    expect(quickIntent("Is it cold?")).toBe("weather");
  });
});

describe("usage quick answer", () => {
  const now = new Date("2026-12-06T08:00:00Z");
  it("recognizes the question in both languages", () => {
    expect(quickIntent("Jarvis, ne kadar kullanım kaldı?")).toBe("usage");
    expect(quickIntent("how much usage is left")).toBe("usage");
  });
  it("says what is left and when the 5-hour window resets", () => {
    const plan = { subscription: null, fiveHour: { percent: 38, resetsAt: "2026-12-06T10:00:00Z" }, sevenDay: { percent: 60, resetsAt: null } };
    expect(quickAnswer("usage", true, now, null, plan)).toBe("5 saatlik limitinde yüzde 62 kaldı, 2 saat sonra yenilenir. Haftalık limitinde yüzde 40 kaldı.");
    expect(quickAnswer("usage", false, now, null, plan)).toBe("62 percent of the 5-hour limit is left; it resets in 2 hours. 40 percent of the weekly limit is left.");
  });
  it("says so when usage is unknown", () => {
    expect(quickAnswer("usage", true, now, null, null)).toMatch(/henüz yok/);
  });
});

describe("status quick answer", () => {
  const now = new Date();
  it("recognizes it and says what is going on", () => {
    expect(quickIntent("Jarvis, durum ne?")).toBe("status");
    expect(quickAnswer("status", true, now, null, null, { running: 2, queued: 0, approvals: 1 })).toBe("2 görev çalışıyor, 1 onay seni bekliyor.");
    expect(quickAnswer("status", false, now, null, null, { running: 1, queued: 1, approvals: 0 })).toBe("1 task is running, 1 is queued.");
    expect(quickAnswer("status", true, now, null, null, { running: 0, queued: 0, approvals: 0 })).toBe("Şu an çalışan bir şey yok.");
  });
});

describe("last task", () => {
  it("hears the question in Turkish and English", () => {
    expect(quickIntent("son görev ne oldu")).toBe("last");
    expect(quickIntent("Jarvis, iş bitti mi?")).toBe("last");
    expect(quickIntent("did the task finish")).toBe("last");
  });

  it("says how the newest task went, with its title", () => {
    const now = new Date();
    expect(quickAnswer("last", true, now, null, null, null, { title: "Fix the login test.", status: "succeeded" })).toBe("Son görev bitti: Fix the login test.");
    expect(quickAnswer("last", false, now, null, null, null, { title: "Deploy", status: "waiting_approval" })).toBe("The last task is waiting for your approval: Deploy.");
    expect(quickAnswer("last", true, now, null, null, null, null)).toBe("Henüz bir görev yok.");
    expect(quickAnswer("last", true, now, null, null, null, undefined)).toBe("Bilgisayara şu an ulaşamıyorum.");
    expect(quickAnswer("last", false, now, null, null, null, { title: "x".repeat(120), status: "failed" })).toMatch(/details are in the app: x{79}…\.$/);
  });
});

describe("read the last reply", () => {
  it("hears it and reads the spoken part of the reply", () => {
    expect(quickIntent("son cevabı oku")).toBe("reply");
    expect(quickIntent("ne dedin?")).toBe("reply");
    expect(quickIntent("say that again")).toBe("reply");
    const now = new Date();
    const last = { title: "t", status: "succeeded" as const, result: "Testler geçti, `npm test` temiz.\n\n## Details\nlong part" };
    expect(quickAnswer("reply", true, now, null, null, null, last)).toBe("Testler geçti, npm test temiz.");
    expect(quickAnswer("reply", true, now, null, null, null, null)).toBe("Okuyacak bir cevap yok.");
    expect(quickAnswer("reply", false, now, null, null, null, { title: "t", status: "succeeded", result: "```\ncode\n```" })).toBe("There's no reply to read.");
  });
});

describe("brief", () => {
  it("hears a greeting on its own, not inside a request", () => {
    expect(quickIntent("Jarvis, günaydın")).toBe("brief");
    expect(quickIntent("good morning")).toBe("brief");
    expect(quickIntent("brief me")).toBe("brief");
    expect(quickIntent("günaydın, testleri çalıştır")).toBeNull();
  });

  it("puts the greeting, date, weather, what runs and the weekly limit together", () => {
    const morning = new Date(2026, 11, 6, 8, 30);
    const said = quickAnswer("brief", true, morning, weather, { subscription: "max", sevenDay: { percent: 76, resetsAt: null } }, { running: 0, queued: 0, approvals: 1 });
    expect(said).toBe("Günaydın. Bugün 6 Aralık Pazar. İstanbul'da hava parçalı bulutlu, 4 derece. 1 onay seni bekliyor. Haftalık limitinde yüzde 24 kaldı.");
    expect(quickAnswer("brief", false, new Date(2026, 11, 6, 20, 0), null, null, null)).toBe("Good evening. Today is Sunday, December 6.");
  });
});

describe("last / reply are whole requests", () => {
  it("answers the bare question and leaves a longer request to a task", () => {
    expect(quickIntent("Jarvis, ne dedin?")).toBe("reply");
    expect(quickIntent("say that again please")).toBe("reply");
    expect(quickIntent("son görev ne oldu")).toBe("last");
    expect(quickIntent("bunu bir daha söyle şuna")).toBeNull();
    expect(quickIntent("repeat that test until it passes")).toBeNull();
  });
});
