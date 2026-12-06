/** Screens a spoken "open …" goes to, matched by stem (speech-to-text drops or adds a letter: "tayarları"). */
const SCREENS: readonly { stem: RegExp; path: string }[] = [
  { stem: /ayar|settings|preferences/i, path: "/settings" },
  { stem: /zamanlanm|schedul/i, path: "/scheduled" },
  { stem: /issue|yapılacak|to-?do/i, path: "/issues" },
  { stem: /e-?posta|mail|inbox/i, path: "/email" },
  { stem: /hafıza|beyin|brain|memory/i, path: "/settings/memory" },
  { stem: /proje|projects?\b/i, path: "/projects" },
  { stem: /eylem|kısayol|actions?\b|shortcuts?\b/i, path: "/actions" },
  { stem: /jest|gesture/i, path: "/gestures" },
  { stem: /onay|approvals?\b/i, path: "/approvals" },
  { stem: /görevler|sohbetler|tasks\b|chats\b/i, path: "/" },
];
const OPEN = /(^|\s)(aç|açar|göster|git|getir|open|show|go to|take me to)(\w*)(\s|$|[.!?])/i;

/**
 * "ayarları aç", "Jarvis e-postayı göster", "open settings": an app screen, opened here at once
 * instead of being sent to the agent. Short sentences only, so a real request that mentions
 * settings ("projedeki ayar dosyasını aç ve …") still goes to the agent.
 */
export function navCommand(text: string): string | null {
  const t = text.trim().replace(/^(hey\s+)?(jarvis|cervis|jervis)[,.]?\s*/i, "");
  if (!OPEN.test(` ${t} `) || t.split(/\s+/).length > 4) return null;
  return SCREENS.find((s) => s.stem.test(t))?.path ?? null;
}
