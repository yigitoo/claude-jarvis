import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { TaskPage, Weather } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { ApiError } from "../../../shared/api/errors";
import { queryKeys } from "../../../shared/api/queryKeys";
import { quickAnswer, quickIntent, type QuickStatus } from "../../voice/conversation/quickAnswer";
import { cancelSaid, isCancelCommand, taskToCancel } from "../../voice/conversation/cancelCommand";
import { upsertTask } from "../../tasks/cache";
import { pendingApprovals, type ApprovalsState } from "../../approvals/reducer";
import { latestPlanUsage } from "../../hud/hooks/usePlanUsage";
import { useActions } from "./useActions";
import { useTriggerAction } from "./useTriggerAction";
import { matchAction } from "../matchAction";
import { spokenMode } from "../../voice/conversation/modeCommand";
import { speaker } from "../../voice/tts/speaker";
import { getSettings, speechLang, updateSettings } from "../../settings/store";
import { modeLabel } from "../../tasks/labels";
import { artifactCommand, pickArtifact } from "../../hud/artifactCommand";
import { navCommand } from "../../voice/conversation/navCommand";
import { exitFullscreen } from "../../hud/fullscreen";
import { FULL_HUD_ROUTE } from "../../hud/fullscreen";
import { openArtifact } from "../../artifacts/uiStore";
import { bridgeCall } from "../../../shared/lib/desktopShell";

/** To the full-screen HUD (Jarvis comes back from the corner orb first): the orb moves aside there. */
function toFullHud(): void {
  bridgeCall(async (b) => b.hideOrb?.(true));
  if (!location.hash.replace(/^#/, "").startsWith(FULL_HUD_ROUTE)) location.hash = `#${FULL_HUD_ROUTE}`;
}

const MODE_SAID: Record<string, { tr: string; en: string }> = {
  ask: { tr: "Salt okunur moda geçtim.", en: "Switched to Ask mode." },
  plan: { tr: "Plan moduna geçtim.", en: "Switched to Plan mode." },
  build: { tr: "Build moduna geçtim. Riskli adımlarda sana sorarım.", en: "Switched to Build mode." },
  full: { tr: "Tam yetki moduna geçtim.", en: "Switched to Full access." },
};

/** From the cache the app keeps live over the event stream: no request needed. */
function currentStatus(qc: QueryClient): QuickStatus | null {
  const tasks = qc.getQueryData<TaskPage>(queryKeys.tasks(null))?.items;
  if (!tasks) return null;
  const approvals = qc.getQueryData<ApprovalsState>(queryKeys.approvals);
  return {
    running: tasks.filter((t) => t.status === "running" || t.status === "waiting_approval").length,
    queued: tasks.filter((t) => t.status === "queued").length,
    approvals: approvals ? pendingApprovals(approvals).length : 0,
  };
}

/** Returns a function that runs the action matching a spoken phrase; true = handled. */
export function useVoiceCommandRouter(): (transcript: string) => boolean {
  const { data: actions } = useActions();
  const { trigger } = useTriggerAction();
  const qc = useQueryClient();
  return useCallback(
    (transcript: string) => {
      // "full moda geç", "/full", "salt okunur moddan çık": the mode for the next requests.
      const mode = spokenMode(transcript, getSettings().mode);
      if (mode) {
        updateSettings({ mode });
        const lang = speechLang(getSettings());
        const said = MODE_SAID[mode] ?? { tr: modeLabel[mode], en: modeLabel[mode] };
        const tr = /[çğıöşü]/i.test(transcript) || lang.startsWith("tr");
        void speaker.speak(tr ? said.tr : said.en, tr ? "tr-TR" : "en-US", { explicit: true });
        return true;
      }
      // "görevi durdur": stops the newest running task and says which.
      if (isCancelCommand(transcript)) {
        const tr = /[çğıöşü]/i.test(transcript) || speechLang(getSettings()).startsWith("tr");
        const lang = tr ? "tr-TR" : "en-US";
        speaker.cancel();
        // The cached first page, or (right after a cold start or a wake-word wake-up) a fresh one.
        const cached = qc.getQueryData<TaskPage>(queryKeys.tasks(null))?.items;
        void (cached ? Promise.resolve(cached) : api.listTasks({ limit: 20 }).then((p) => p.items, () => null))
          .then((items) => {
            if (!items) return speaker.speak(cancelSaid(null, tr, "offline"), lang, { explicit: true });
            const target = taskToCancel(items);
            if (!target) return speaker.speak(cancelSaid(null, tr), lang, { explicit: true });
            return api.cancelTask(target.id).then(
              (t) => {
                upsertTask(qc, t);
                return speaker.speak(cancelSaid(target, tr), lang, { explicit: true });
              },
              // 409: it finished before the stop arrived (the cache was a step behind).
              (e: unknown) => speaker.speak(cancelSaid(target, tr, e instanceof ApiError && e.status === 409 ? "done" : e instanceof ApiError && e.kind === "network" ? "offline" : true), lang, { explicit: true }),
            );
          });
        return true;
      }
      // "saat kaç", "hava nasıl": answered here at once, no chat started.
      const quick = quickIntent(transcript);
      if (quick) {
        const tr = /[çğıöşü]/i.test(transcript) || speechLang(getSettings()).startsWith("tr");
        const weather: Promise<Weather | null> =
          quick === "weather" || quick === "brief"
            ? qc.fetchQuery({ queryKey: queryKeys.weather, queryFn: ({ signal }) => api.weather(signal), staleTime: 5 * 60_000 }).catch(() => null)
            : Promise.resolve(null);
        const page = qc.getQueryData<TaskPage>(queryKeys.tasks(null));
        const plan = quick === "usage" || quick === "brief" ? (latestPlanUsage(page?.items ?? [])?.plan ?? null) : null;
        const status = quick === "status" || quick === "brief" ? currentStatus(qc) : null;
        // The newest turn by start time (pinned chats may sit first); for "read it again", the newest with a reply.
        const pool = quick === "reply" ? page?.items.filter((t) => t.status === "succeeded" && t.result) : page?.items;
        const last = (quick === "last" || quick === "reply") && pool ? pool.reduce<TaskPage["items"][number] | null>((a, t) => (!a || t.createdAt > a.createdAt ? t : a), null) : undefined;
        void weather.then((w) => {
          const said = quickAnswer(quick, tr, new Date(), w, plan, status, last);
          // A reply is read in its own language, whatever the question was asked in.
          const lang = quick === "reply" && last?.result ? (/[çğışüöİ]/i.test(said) ? "tr-TR" : "en-US") : tr ? "tr-TR" : "en-US";
          speaker.speak(said, lang, { explicit: true });
        });
        return true;
      }
      // "ayarları aç": that screen, here and now (out of the HUD and its full screen, back from the
      // corner orb), not a task for the agent.
      const screen = navCommand(transcript);
      if (screen) {
        bridgeCall(async (b) => b.hideOrb?.(true));
        exitFullscreen();
        location.hash = `#${screen}`;
        return true;
      }
      // "son artefaktı aç": the full HUD, with it on the stage; "bir artefakt yap": the HUD, then
      // the request runs as a task and what it makes lands on the stage.
      const art = artifactCommand(transcript);
      if (art === "make") toFullHud();
      if (art === "show") {
        toFullHud();
        const tr = /[çğıöşü]/i.test(transcript) || speechLang(getSettings()).startsWith("tr");
        void qc
          .fetchQuery({ queryKey: queryKeys.artifacts(null), queryFn: () => api.listArtifacts({}), staleTime: 30_000 })
          .then(
            (list) => {
              const a = pickArtifact(list, transcript);
              if (a) openArtifact(a.id);
              else void speaker.speak(tr ? "Henüz bir artefakt yok." : "There's no artifact yet.", tr ? "tr-TR" : "en-US", { explicit: true });
            },
            () => void speaker.speak(tr ? "Artefaktlara ulaşamadım." : "I couldn't reach the artifacts.", tr ? "tr-TR" : "en-US", { explicit: true }),
          );
        return true;
      }
      const action = matchAction(actions ?? [], transcript);
      if (!action) return false;
      trigger(action, "voice");
      return true;
    },
    [actions, trigger, qc],
  );
}
