/**
 * What Jarvis answers or does on the spot when spoken to, without starting a chat. Shown in
 * Settings > Voice; each phrase here is one the matchers in conversation/ accept (see the test).
 */
export const VOICE_PHRASES: readonly { what: string; tr: string; en: string }[] = [
  { what: "A short brief", tr: "Günaydın", en: "Good morning" },
  { what: "What is running", tr: "Durum ne", en: "What's running" },
  { what: "How the last task went", tr: "Son görev ne oldu", en: "Did the task finish" },
  { what: "Read the last reply again", tr: "Son cevabı oku", en: "Say that again" },
  { what: "Stop the running task", tr: "Görevi durdur", en: "Stop the task" },
  { what: "Plan usage left", tr: "Ne kadar kullanım kaldı", en: "How much usage is left" },
  { what: "Weather", tr: "Hava nasıl", en: "What's the weather" },
  { what: "Time and date", tr: "Saat kaç", en: "What time is it" },
  { what: "Mode for the next chats", tr: "Full moda geç", en: "Switch to plan mode" },
  { what: "Stop talking", tr: "Sus", en: "Stop" },
];
