import { SelectPill } from "../../../shared/ui/SelectPill";
import { stopSpeaking } from "../../voice/speech";
import { Switch } from "../../../shared/ui/Switch";
import { isRecognitionSupported } from "../../voice/recognition";
import { speechLang, updateSettings, useSettings, type VoiceLang } from "../store";
import { SettingsGroup } from "./SettingsGroup";

export function VoiceSection() {
  const s = useSettings();
  const langs: { value: VoiceLang; label: string }[] = [
    { value: "auto", label: `Device (${speechLang({ voiceLang: "auto" })})` },
    { value: "en-US", label: "English" },
    { value: "tr-TR", label: "Türkçe" },
  ];
  return (
    <SettingsGroup title="Voice">
      <div className="flex min-h-14 items-center justify-between gap-4 py-2">
        <div>
          <p className="text-sm font-medium">Dictation language</p>
          {!isRecognitionSupported() ? <p className="text-sm text-muted">Not supported in this browser; typing still works.</p> : null}
        </div>
        <SelectPill label="Dictation language" value={s.voiceLang} options={langs} onChange={(v) => updateSettings({ voiceLang: v as VoiceLang })} />
      </div>
      <Switch
        checked={s.wakeWord}
        onChange={(v) => updateSettings({ wakeWord: v })}
        label="Hands-free “Jarvis”"
        description="Listens while the app is open. Say “Jarvis, open Spotify” or “Jarvis, summarize today's commits”."
      />
      <Switch checked={s.speakResults} onChange={(v) => {
          updateSettings({ speakResults: v });
          if (!v) stopSpeaking();
        }} label="Read results aloud" description="Speaks the summary when a task you started finishes." />
      <Switch checked={s.haptics} onChange={(v) => updateSettings({ haptics: v })} label="Haptics" description="Vibrate for new approvals, stronger for high risk (where supported)." />
    </SettingsGroup>
  );
}
