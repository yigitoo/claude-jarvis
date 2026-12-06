import { speakableText, type PlanUsage, type Task, type TaskStatus, type Weather } from "@superskill/protocol";

/** Questions Jarvis answers on the spot, without starting a chat. */
export type QuickIntent = "time" | "date" | "weather" | "usage" | "status" | "last" | "reply" | "brief";

const MAX_WORDS = 7;
const INTENTS: [QuickIntent, RegExp][] = [
  // The whole sentence only: "günaydın, testleri çalıştır" is a request, not a greeting.
  ["brief", /^(?:(?:jarvis )?günaydın(?: jarvis)?|günün özeti|bugünü özetle|brifing ver|bana özet geç|good morning(?: jarvis)?|brief me|daily brief|morning brief|give me the rundown)[,]?$/i],
  ["time", /(?:^|\s)(saat kaç|saat kac|saati söyle|what time is it|what's the time|whats the time|tell me the time)(?=\s|$|[,.!?])/i],
  ["date", /(?:^|\s)(bugün ayın kaçı|bugün günlerden ne|bugün ne günü|bugünün tarihi|tarih ne|hangi gündeyiz|what day is it|what's the date|whats the date|today's date|what is the date)(?=\s|$|[,.!?])/i],
  ["usage", /(?:^|\s)(ne kadar kullanım kaldı|kullanım ne durumda|kullanımım ne kadar|limitim ne kadar|ne kadar limit kaldı|kaç yüzde kaldı|how much usage is left|how much usage left|usage left|how much is left|what's my usage|whats my usage)(?=\s|$|[,.!?])/i],
  ["status", /(?:^|\s)(durum ne|durum nedir|ne yapıyorsun|neler oluyor|kaç görev çalışıyor|çalışan görev var mı|onay bekleyen var mı|what are you doing|what's running|whats running|status report|anything running|any approvals)(?=\s|$|[,.!?])/i],
  // Whole requests only (these two), so "bunu bir daha söyle şuna" is still sent as a task.
  ["last", /^(?:(?:please|lütfen) )?(?:son görev ne oldu|son görev nasıl gitti|son görev bitti mi|son iş ne oldu|görev bitti mi|iş bitti mi|what happened to the last task|what happened with the last task|how did the last task go|did the task finish|did the last task finish|is the task done)(?: (?:please|lütfen|jarvis))?[,]?$/i],
  ["reply", /^(?:(?:please|lütfen) )?(?:son cevabı oku|son cevabı tekrar oku|cevabı tekrar oku|cevabı oku|ne dedin|tekrar söyle|bir daha söyle|read the last reply|read the last answer|read that again|say that again|repeat that|what did you say)(?: (?:please|lütfen|jarvis))?[,]?$/i],
  ["weather", /(?:^|\s)(hava nasıl|hava durumu|dışarısı nasıl|hava soğuk mu|hava sıcak mı|kaç derece|what's the weather|whats the weather|how's the weather|hows the weather|weather like|is it cold|is it hot)(?=\s|$|[,.!?])/i],
];

/** A short spoken question with one of the quick intents, or null (then it is a normal request). */
export function quickIntent(text: string): QuickIntent | null {
  const raw = text.trim().replace(/^(?:hey |ok )?jarvis[, ]+/i, "").replace(/[.!?]+$/, "");
  // Turkish casing only for Turkish text: "Is it cold?" must not become "ıs it cold".
  const t = /[çğıöşüİ]/i.test(raw) ? raw.toLocaleLowerCase("tr") : raw.toLowerCase();
  if (!t || t.split(/\s+/).length > MAX_WORDS) return null;
  for (const [intent, re] of INTENTS) if (re.test(t)) return intent;
  return null;
}

const TR_SUMMARY: Record<string, string> = {
  Clear: "açık",
  "Partly cloudy": "parçalı bulutlu",
  Overcast: "kapalı",
  Fog: "sisli",
  Drizzle: "çiseliyor",
  Rain: "yağmurlu",
  Snow: "karlı",
  Showers: "sağanak yağışlı",
  "Snow showers": "kar sağanaklı",
  Thunderstorm: "gök gürültülü fırtına var",
};

/** What Jarvis says back. `weather` / `plan` are null when not known (no network, an API key). */
/** What is going on right now, for the "status" answer. */
export interface QuickStatus {
  running: number;
  queued: number;
  approvals: number;
}

/** The newest turn, for "son görev ne oldu"; undefined = the list isn't loaded, null = no tasks. */
export type QuickLast = (Pick<Task, "title" | "status"> & Partial<Pick<Task, "result">>) | null | undefined;

export function quickAnswer(intent: QuickIntent, tr: boolean, now: Date, weather: Weather | null, plan: PlanUsage | null = null, status: QuickStatus | null = null, last: QuickLast = undefined): string {
  const locale = tr ? "tr-TR" : "en-US";
  if (intent === "time") {
    const t = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: !tr }).format(now);
    return tr ? `Saat ${t}.` : `It's ${t}.`;
  }
  if (intent === "date") {
    const d = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(now);
    return tr ? `Bugün ${d}.` : `Today is ${d}.`;
  }
  if (intent === "usage") return usageAnswer(plan, tr, now);
  if (intent === "status") return statusAnswer(status, tr);
  if (intent === "last") return lastAnswer(last, tr);
  if (intent === "reply") return replyAnswer(last, tr);
  if (intent === "brief") return briefAnswer(tr, now, weather, plan, status);
  return weatherAnswer(weather, tr);
}

function weatherAnswer(weather: Weather | null, tr: boolean): string {
  if (!weather) return tr ? "Hava durumuna şu an ulaşamıyorum." : "I can't reach the weather right now.";
  const deg = Math.round(weather.temperatureC);
  if (tr) return `${weather.place === "Istanbul" ? "İstanbul" : weather.place}'da hava ${TR_SUMMARY[weather.summary] ?? weather.summary.toLocaleLowerCase()}, ${deg} derece.`;
  return `It's ${deg} degrees and ${weather.summary.toLowerCase()} in ${weather.place}.`;
}

/**
 * "Günaydın. Bugün 6 Aralık Pazar. İstanbul'da hava bulutlu, 4 derece. Şu an çalışan bir şey
 * yok. Haftalık limitinde yüzde 24 kaldı." Each part only when it is known.
 */
function briefAnswer(tr: boolean, now: Date, weather: Weather | null, plan: PlanUsage | null, status: QuickStatus | null): string {
  const h = now.getHours();
  const hello = tr ? (h >= 5 && h < 12 ? "Günaydın." : h < 18 && h >= 12 ? "İyi günler." : "İyi akşamlar.") : h >= 5 && h < 12 ? "Good morning." : h < 18 && h >= 12 ? "Good afternoon." : "Good evening.";
  const date = new Intl.DateTimeFormat(tr ? "tr-TR" : "en-US", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const parts = [hello, tr ? `Bugün ${date}.` : `Today is ${date}.`];
  if (weather) parts.push(weatherAnswer(weather, tr));
  if (status) parts.push(statusAnswer(status, tr));
  if (plan?.sevenDay) parts.push(tr ? `Haftalık limitinde yüzde ${left(plan.sevenDay.percent)} kaldı.` : `${left(plan.sevenDay.percent)} percent of the weekly limit is left.`);
  return parts.join(" ");
}

const left = (percent: number) => Math.max(0, Math.round(100 - percent));

/** "5 saatlik limitinde yüzde 62 kaldı, 2 saat sonra yenilenir. Haftalık limitinde yüzde 40 kaldı." (no number suffixes to get wrong) */
function usageAnswer(plan: PlanUsage | null, tr: boolean, now: Date): string {
  if (!plan || (!plan.fiveHour && !plan.sevenDay)) return tr ? "Kullanım bilgisi henüz yok. Bir görev çalışınca öğrenirim." : "I don't know your usage yet. I'll learn it after the next run.";
  const parts: string[] = [];
  const five = plan.fiveHour;
  if (five) {
    const mins = five.resetsAt ? Math.round((Date.parse(five.resetsAt) - now.getTime()) / 60_000) : null;
    const when = mins !== null && mins > 0 ? (mins >= 60 ? (tr ? `${Math.round(mins / 60)} saat` : `${Math.round(mins / 60)} hours`) : tr ? `${mins} dakika` : `${mins} minutes`) : null;
    parts.push(tr ? `5 saatlik limitinde yüzde ${left(five.percent)} kaldı${when ? `, ${when} sonra yenilenir` : ""}.` : `${left(five.percent)} percent of the 5-hour limit is left${when ? `; it resets in ${when}` : ""}.`);
  }
  if (plan.sevenDay) parts.push(tr ? `Haftalık limitinde yüzde ${left(plan.sevenDay.percent)} kaldı.` : `${left(plan.sevenDay.percent)} percent of the weekly limit is left.`);
  return parts.join(" ");
}

/** "2 görev çalışıyor, 1 onay seni bekliyor." / "Nothing is running." */
function statusAnswer(s: QuickStatus | null, tr: boolean): string {
  if (!s) return tr ? "Bilgisayara şu an ulaşamıyorum." : "I can't reach the computer right now.";
  const parts: string[] = [];
  if (s.running) parts.push(tr ? `${s.running} görev çalışıyor` : `${s.running} task${s.running === 1 ? " is" : "s are"} running`);
  if (s.queued) parts.push(tr ? `${s.queued} görev sırada` : `${s.queued} ${s.queued === 1 ? "is" : "are"} queued`);
  if (s.approvals) parts.push(tr ? `${s.approvals} onay seni bekliyor` : `${s.approvals} approval${s.approvals === 1 ? " is" : "s are"} waiting for you`);
  if (parts.length === 0) return tr ? "Şu an çalışan bir şey yok." : "Nothing is running right now.";
  const said = parts.join(", ");
  return `${said[0]!.toUpperCase()}${said.slice(1)}.`;
}

const LAST_TR: Record<TaskStatus, string> = {
  succeeded: "Son görev bitti",
  failed: "Son görev başarısız oldu, ayrıntılar uygulamada",
  cancelled: "Son görev iptal edildi",
  running: "Son görev hâlâ çalışıyor",
  waiting_approval: "Son görev onayını bekliyor",
  queued: "Son görev sırada bekliyor",
};
const LAST_EN: Record<TaskStatus, string> = {
  succeeded: "The last task is done",
  failed: "The last task failed; the details are in the app",
  cancelled: "The last task was cancelled",
  running: "The last task is still running",
  waiting_approval: "The last task is waiting for your approval",
  queued: "The last task is queued",
};

/** "Son görev bitti: Fix the login test." Titles are clipped so a long prompt isn't read out. */
function lastAnswer(last: QuickLast, tr: boolean): string {
  if (last === undefined) return tr ? "Bilgisayara şu an ulaşamıyorum." : "I can't reach the computer right now.";
  if (last === null) return tr ? "Henüz bir görev yok." : "There are no tasks yet.";
  const title = last.title.length > 80 ? `${last.title.slice(0, 79)}…` : last.title;
  return `${(tr ? LAST_TR : LAST_EN)[last.status]}: ${title.replace(/[.!?]+$/, "")}.`;
}

/** "son cevabı oku": the spoken part of the newest reply, the same text a voice turn reads. */
function replyAnswer(last: QuickLast, tr: boolean): string {
  if (last === undefined) return tr ? "Bilgisayara şu an ulaşamıyorum." : "I can't reach the computer right now.";
  const text = last?.result ? speakableText(last.result) : "";
  if (!text) return tr ? "Okuyacak bir cevap yok." : "There's no reply to read.";
  return text;
}
