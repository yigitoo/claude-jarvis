import { useEffect, useRef } from "react";
import { dispatchVoice } from "./voiceMode";

/** Reports a mic owner's listening edges (and an unmount while listening) to voice mode. */
export function useListeningSignal(listening: boolean): void {
  const was = useRef(false);
  useEffect(() => {
    if (listening === was.current) return;
    was.current = listening;
    dispatchVoice({ type: listening ? "listen-start" : "listen-end" });
  }, [listening]);
  useEffect(
    () => () => {
      if (!was.current) return;
      was.current = false;
      dispatchVoice({ type: "listen-end" });
    },
    [],
  );
}
