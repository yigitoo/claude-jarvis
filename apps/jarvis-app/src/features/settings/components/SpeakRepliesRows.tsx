import type { ReactNode } from "react";
import type { TtsStatus } from "@superskill/protocol";
import { Volume2 } from "lucide-react";
import { Check } from "lucide-react";
import { useId } from "react";
import { cx } from "../../../shared/lib/cx";
import { IconButton } from "../../../shared/ui/IconButton";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill, type SelectOption } from "../../../shared/ui/SelectPill";
import { Switch } from "../../../shared/ui/Switch";
import { speak, stopSpeaking } from "../../voice/speech";
import { pickVoice, rankVoices, useBrowserVoices, voiceLabel, type VoiceInfo } from "../../voice/tts/browserVoices";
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
  const ranked = rankVoices(voices, lang);
  const best = ranked[0];
  return [
    { value: AUTO, label: best ? `Best available · ${voiceLabel(best)}` : "System default" },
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

/** The three ways to talk back as radio rows in the settings card's own type scale. */
function ProviderList({ value, choices, onChange }: { value: SpeakReplies; choices: ProviderChoice[]; onChange: (v: SpeakReplies) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Speak replies" className="mt-1 flex flex-col">
      {choices.map((c) => {
        const checked = c.value === value;
        return (
          <label
            key={c.value}
            className={cx(
              "pressable -mx-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-2 has-focus-visible:outline-2 has-focus-visible:outline-signal",
              c.disabled && "cursor-not-allowed hover:bg-transparent",
            )}
          >
            <input type="radio" name={name} value={c.value} checked={checked} disabled={c.disabled} onChange={() => onChange(c.value)} className="sr-only" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={cx("text-sm", c.disabled && "text-muted")}>{c.label}</span>
              <span className="text-xs text-muted">{c.hint}</span>
            </span>
            <Check className={cx("size-4 shrink-0", checked ? "text-fg" : "invisible")} strokeWidth={2} aria-hidden="true" />
          </label>
        );
      })}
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
            </Row>
          ) : null}
          <Row label={usesKokoro ? "Browser voice" : "Voice"} description={usesKokoro ? "For languages Kokoro doesn't speak, like Türkçe." : undefined}>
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
          <Switch checked={s.speakResults} onChange={(v) => updateSettings({ speakResults: v })} label="Read typed tasks aloud" description="Also speaks the summary when a task you typed finishes." />
        </>
      ) : null}
    </>
  );
}
