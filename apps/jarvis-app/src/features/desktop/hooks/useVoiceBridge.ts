import { useEffect, useRef, useState } from "react";
import { bridgeCall, desktopBridge, hasNativeVoicePill, type VoiceState } from "../../../shared/lib/desktopShell";
import { stopVoice, voiceMode, type VoicePhase } from "../../voice/voiceMode";
import { micBusyElsewhere } from "../../voice/wakeStore";

/**
 * Main window and HUD: mirror voice mode to the desktop app's pill window (state changes only,
 * no audio levels: the pill window measures the mic itself). An "off" from elsewhere, such as
 * a click on the pill, stops voice mode here.
 */
export function useVoiceBridge() {
  const { phase } = voiceMode.use();
  const sent = useRef<VoicePhase>("off");

  useEffect(() => {
    if (phase === sent.current || !hasNativeVoicePill()) return;
    sent.current = phase;
    bridgeCall(async (b) => b.setVoiceState?.(phase));
  }, [phase]);

  useEffect(
    () =>
      desktopBridge()?.on("voice-state", ({ state }) => {
        // The pill window is recording for the talk key (this window's voice mode is idle).
        micBusyElsewhere.set((state === "listening" || state === "transcribing") && voiceMode.get().phase === "off");
        if (state !== "off" || voiceMode.get().phase === "off") return;
        sent.current = "off";
        stopVoice();
      }),
    [],
  );
}

/** Pill window: the voice state the other Jarvis windows report. */
export function useRemoteVoiceState(): VoiceState {
  const [state, setState] = useState<VoiceState>("off");
  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge) return;
    let heard = false;
    bridgeCall(async (b) => {
      const initial = (await b.getState()).voiceState;
      if (initial && !heard) setState(initial);
    });
    return bridge.on("voice-state", (detail) => {
      heard = true;
      setState(detail.state);
    });
  }, []);
  return state;
}
