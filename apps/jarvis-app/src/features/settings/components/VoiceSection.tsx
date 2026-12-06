import { SelectPill } from "../../../shared/ui/SelectPill";
import { Switch } from "../../../shared/ui/Switch";
import { speechLang, updateSettings, useSettings, type VoiceLang } from "../store";
import { SettingsGroup } from "./SettingsGroup";
import { SpeakRepliesRows } from "./SpeakRepliesRows";
import { SpeechEngineRow } from "./SpeechEngineRow";
import { DictationModelRow } from "./DictationModelRow";
import { VOICE_PHRASES } from "../../voice/phrases";

export function VoiceSection() {
  const s = useSettings();
  const langs: { value: VoiceLang; label: string }[] = [
    { value: "auto", label: `Device (${speechLang({ voiceLang: "auto" })})` },
    { value: "en-US", label: "English" },
    { value: "tr-TR", label: "Türkçe" },
  ];
  return (
    <SettingsGroup title="Voice">
      <SpeechEngineRow />
      <DictationModelRow />
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <p className="text-sm font-medium">Dictation language</p>
        <SelectPill label="Dictation language" value={s.voiceLang} options={langs} onChange={(v) => updateSettings({ voiceLang: v as VoiceLang })} />
      </div>
      <Switch
        checked={s.wakeWord}
        onChange={(v) => updateSettings({ wakeWord: v })}
        label="Hands-free “Jarvis”"
        description="Listens while the app is open. Say “Jarvis, open Spotify” or “Jarvis, summarize today's commits”."
      />
      <SpeakRepliesRows />
      <details className="group py-3">
        <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
          What you can say
          <span aria-hidden="true" className="text-subtle transition-transform group-open:rotate-90">›</span>
        </summary>
        <p className="mt-1 text-xs text-muted">Answered at once, without starting a chat. Anything else becomes a request.</p>
        <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
          {VOICE_PHRASES.map((p) => (
            <div key={p.what} className="contents">
              <dt className="text-muted">{p.what}</dt>
              <dd className="text-right">
                “{p.tr}” <span className="text-subtle">· “{p.en}”</span>
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <Switch checked={s.haptics} onChange={(v) => updateSettings({ haptics: v })} label="Haptics" description="Vibrate for new approvals, stronger for high risk (where supported)." />
    </SettingsGroup>
  );
}
