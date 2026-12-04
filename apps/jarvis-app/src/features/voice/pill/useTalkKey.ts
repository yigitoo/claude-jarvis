import { useEffect, useRef, useState } from "react";
import { bridgeCall, desktopBridge, type VoiceState } from "../../../shared/lib/desktopShell";
import { speechLang, useSettings } from "../../settings/store";
import { useSpeechEngine } from "../useSpeechEngine";
import { createTalkTurns, type TalkTurns } from "./talkTurn";

/**
 * Pill window: answers the desktop app's talk key (`talk` events) with talkTurn.ts. Returns the
 * turns so a tap on the pill can finish a recording instead of dropping it.
 */
export function useTalkKey(state: VoiceState): TalkTurns | null {
  const engine = useSpeechEngine();
  const lang = speechLang(useSettings());
  const latest = useRef({ engine, lang, state });
  latest.current = { engine, lang, state };
  const [turns, setTurns] = useState<TalkTurns | null>(null);

  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge?.submitVoiceCommand) return;
    const created = createTalkTurns({
      engine: () => latest.current.engine,
      lang: () => latest.current.lang,
      state: () => latest.current.state,
      report: (next) => bridgeCall(async (b) => b.setVoiceState?.(next)),
      submit: (text) => bridge.submitVoiceCommand?.(text) ?? Promise.reject(new Error("bridge too old")),
      setTimer: (run, ms) => {
        const t = setTimeout(run, ms);
        return () => clearTimeout(t);
      },
    });
    setTurns(created);
    const off = bridge.on("talk", ({ action }) => (action === "start" ? created.start() : created.stop()));
    return () => {
      off();
      created.dispose();
    };
  }, []);

  return turns;
}
