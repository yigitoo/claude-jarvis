import type { ReactNode } from "react";
import type { TtsStatus } from "@superskill/protocol";
import { Volume2 } from "lucide-react";
import { OptionCards } from "../../../shared/ui/OptionCards";
import { IconButton } from "../../../shared/ui/IconButton";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill, type SelectOption } from "../../../shared/ui/SelectPill";
import { Switch } from "../../../shared/ui/Switch";
import { speak, stopSpeaking } from "../../voice/speech";
import { offeredVoices, pickVoice, useBrowserVoices, voiceLabel, type VoiceInfo } from "../../voice/tts/browserVoices";
import { kokoroVoiceLabel, kokoroVoiceName, kokoroVoicesFor } from "../../voice/tts/kokoroVoices";
import { useTtsStatus } from "../../voice/tts/useTtsStatus";
import { speechLang, updateSettings, useSettings, type SpeakReplies } from "../store";

/** The speeds offered (the protocol allows 0.5..2). */
const SPEEDS = ["0.85", "1", "1.15", "1.3"] as const;
const AUTO = "";

const SAMPLE: Record<string, string> = {
  tr: "Merhaba, ben Jarvis. Nasıl yardımcı olabilirim?",
  en: "Good evening. How can I help?",
};

const baseOf = (lang: string) => lang.split("-")[0]!.toLowerCase();

/** What Settings says about Kokoro on the computer, from GET /v1/speech/tts/status. */
export function kokoroSummary(status: TtsStatus | undefined, pending: boolean, lang: string): { hint: string; ready: boolean } {
  if (pending) return { hint: "Checking your computer…", ready: false };
  if (!status) return { hint: "Couldn't reach speech out on your computer.", ready: false };
  if (status.state === "disabled") return { hint: `Off on your computer. ${status.hint ?? ""}`.trim(), ready: false };
  if (!status.ready) {
    const why = [status.detail?.replace(/\.$/, ""), status.hint].filter(Boolean).join(". ");
    return { hint: `Not ready: ${why || status.state}`, ready: false };
  }
  const speaks = status.languages.some((l) => baseOf(l) === baseOf(lang));
  return { hint: speaks ? "Ready. Natural voice, made on your computer." : "Ready for English and others. This language uses the browser voice.", ready: true };
}

export function browserVoiceOptions(voices: readonly VoiceInfo[], lang: string): SelectOption[] {
  const ranked = offeredVoices(voices, lang);
  const best = ranked[0];
  return [
    { value: AUTO, label: best ? `Automatic · ${voiceLabel(best)}` : "System default" },
    ...ranked.map((v) => ({ value: v.voiceURI, label: v.localService ? voiceLabel(v) : `${voiceLabel(v)} · online` })),
  ];
}

function nearestSpeed(rate: number): (typeof SPEEDS)[number] {
  return SPEEDS.reduce((a, b) => (Math.abs(Number(b) - rate) < Math.abs(Number(a) - rate) ? b : a));
}

/** A setting with its control on the right; the description runs full width below, so a picker never squeezes it. */
function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="py-2">
      <div className="flex min-h-10 items-center justify-between gap-4">
        <p className="shrink-0 text-sm font-medium">{label}</p>
        <div className="flex min-w-0 items-center gap-1">{children}</div>
      </div>
      {description ? <p className="pb-1 text-sm text-muted">{description}</p> : null}
    </div>
  );
}

interface ProviderChoice {
  value: SpeakReplies;
  label: string;
  hint: string;
  disabled?: boolean;
}

/** The three ways to talk back, as cards that read as choices. */
function ProviderList({ value, choices, onChange }: { value: SpeakReplies; choices: ProviderChoice[]; onChange: (v: SpeakReplies) => void }) {
  return (
    <div className="mt-3">
      <OptionCards label="Speak replies" value={value} options={choices.map((c) => ({ value: c.value, label: c.label, hint: c.hint, disabled: c.disabled }))} onChange={onChange} />
    </div>
  );
}

/** Settings > Voice: how Jarvis talks back (provider, voice, speed). */
export function SpeakRepliesRows() {
  const s = useSettings();
  const status = useTtsStatus();
  const voices = useBrowserVoices();
  const lang = speechLang(s);
  const base = baseOf(lang);
  const kokoro = kokoroSummary(status.data, status.isPending, lang);

  const choices: ProviderChoice[] = [
    { value: "off", label: "Off", hint: "Replies stay on screen." },
    { value: "browser", label: "Browser voice", hint: "This device's voices. Works offline and in Türkçe." },
    { value: "kokoro", label: "Kokoro on this Mac", hint: kokoro.hint, disabled: !kokoro.ready && s.speakReplies !== "kokoro" },
  ];
  const usesKokoro = s.speakReplies === "kokoro" && kokoro.ready;
  const kokoroVoices = status.data ? kokoroVoicesFor(status.data.voices, lang) : [];
  const defaultKokoro = status.data?.voice ?? "";
  const browserOptions = browserVoiceOptions(voices, lang);
  const chosenBrowser = pickVoice(voices, lang, s.browserVoices[base]);
  const browserVisible = chosenBrowser ? voiceLabel(chosenBrowser) : "System default";
  const hear = () => speak(SAMPLE[base] ?? SAMPLE.en!, lang);
  // Türkçe is spoken on the computer by EMA Lightning when the daemon lists "tr".
  const emaReady = usesKokoro && (status.data?.languages ?? []).some((l) => baseOf(l) === "tr");
  const hearEma = () => speak(SAMPLE.tr!, "tr-TR");
  // Kokoro has no Türkçe: the preview is always English, so it really comes from Kokoro.
  const hearKokoro = () => speak(SAMPLE.en!, "en-US");

  return (
    <>
      <div className="py-3">
        <p className="text-sm font-medium">Speak replies</p>
        <p className="mt-0.5 text-sm text-muted">When you talk to Jarvis, it answers out loud. Talking again interrupts it.</p>
        <ProviderList
          value={s.speakReplies}
          choices={choices}
          onChange={(v) => {
            updateSettings({ speakReplies: v });
            if (v === "off") stopSpeaking();
          }}
        />
      </div>
      {s.speakReplies !== "off" ? (
        <>
          {usesKokoro ? (
            <Row label="Kokoro voice">
              <SelectPill
                label="Kokoro voice"
                className="max-w-48"
                value={s.kokoroVoice ?? AUTO}
                visibleLabel={kokoroVoiceName(s.kokoroVoice ?? defaultKokoro)}
                options={[{ value: AUTO, label: `Default · ${kokoroVoiceLabel(defaultKokoro)}` }, ...kokoroVoices.map((v) => ({ value: v, label: kokoroVoiceLabel(v) }))]}
                onChange={(v) => updateSettings({ kokoroVoice: v || null })}
              />
              <IconButton label="Hear this Kokoro voice" onClick={hearKokoro}>
                <Volume2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            </Row>
          ) : null}
          {usesKokoro ? (
            <Row label="Türkçe voice" description={emaReady ? "Replies in Turkish use EMA Lightning, made on your computer." : "EMA Lightning isn't set up on your computer, so Turkish uses the browser voice. Run jarvis setup to add it."}>
              {emaReady ? (
                <>
                  <span className="text-sm text-muted">EMA Lightning</span>
                  <IconButton label="Hear the Türkçe voice" onClick={hearEma}>
                    <Volume2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                </>
              ) : (
                <span className="text-sm text-muted">Browser voice</span>
              )}
            </Row>
          ) : null}
          <Row label={usesKokoro ? "Browser voice" : "Voice"} description={usesKokoro ? (emaReady ? "Only for languages your computer can't speak." : "For languages Kokoro doesn't speak, like Türkçe.") : undefined}>
            <SelectPill
              label={usesKokoro ? "Browser voice" : "Voice"}
              className="max-w-48"
              value={s.browserVoices[base] ?? AUTO}
              options={browserOptions}
              visibleLabel={browserVisible}
              onChange={(v) => {
                const { [base]: _drop, ...rest } = s.browserVoices;
                updateSettings({ browserVoices: v ? { ...rest, [base]: v } : rest });
              }}
            />
            <IconButton label="Hear this voice" onClick={hear}>
              <Volume2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          </Row>
          <Row label="Speed">
            <Segmented
              label="Speaking speed"
              className="w-44"
              value={nearestSpeed(s.speechRate)}
              options={SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
              onChange={(v) => updateSettings({ speechRate: Number(v) })}
            />
          </Row>
          <Switch checked={s.speakResults} onChange={(v) => updateSettings({ speakResults: v })} label="Read typed replies aloud" description="Also speaks the summary when a message you typed is answered." />
        </>
      ) : null}
    </>
  );
}
