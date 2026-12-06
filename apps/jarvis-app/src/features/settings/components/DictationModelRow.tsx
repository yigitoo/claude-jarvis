import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast } from "../../../shared/toast/toast";
import { OptionCards } from "../../../shared/ui/OptionCards";
import { useSpeechStatus } from "../../voice/useSpeechEngine";

type Provider = "whisper" | "parakeet";

/**
 * Which model turns speech into text on the computer. Parakeet is faster but English-only;
 * whisper.cpp also takes Turkish, and catches whatever Parakeet cannot.
 */
export function DictationModelRow() {
  const status = useSpeechStatus().data;
  const qc = useQueryClient();
  const set = useMutation({
    mutationFn: (p: Provider) => api.setSpeechProvider(p),
    onSuccess: (s) => {
      qc.setQueryData(queryKeys.speechStatus, s);
      const parakeet = s.engines.find((e) => e.id === "parakeet");
      if (s.provider === "parakeet" && parakeet && !parakeet.available) {
        toast("Parakeet isn't installed yet", "info", { description: "whisper.cpp keeps transcribing until it is." });
      } else toast(s.provider === "parakeet" ? "Dictation uses Parakeet" : "Dictation uses whisper.cpp", "success");
    },
    onError: (e) => toast("Couldn't change the model", "danger", { description: e.message }),
  });
  if (!status?.enabled || !status.provider) return null;
  const value: Provider = set.isPending ? (set.variables ?? "whisper") : status.provider === "parakeet" ? "parakeet" : "whisper";
  const parakeet = status.engines.find((e) => e.id === "parakeet");
  const parakeetMissing = value === "parakeet" && parakeet && !parakeet.available;
  return (
    <div className="flex flex-col gap-3 py-3">
      <div>
        <p className="text-sm font-medium">Dictation model</p>
        <p className="mt-0.5 text-sm text-muted">Runs on your computer; audio never leaves it.</p>
      </div>
      <OptionCards
        label="Dictation model"
        columns={2}
        value={value}
        onChange={(v) => set.mutate(v)}
        options={[
          { value: "whisper", label: "whisper.cpp", hint: "Many languages, Türkçe included." },
          { value: "parakeet", label: "Parakeet", badge: "English", hint: parakeetMissing ? "Not installed yet: whisper.cpp fills in until it is." : "Fastest and most accurate in English." },
        ]}
      />
    </div>
  );
}
