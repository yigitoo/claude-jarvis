import { useEffect, useMemo, useRef } from "react";
import { acquireCapture, isCaptureSupported, releaseCapture, type Capture } from "../pcmCapture";
import { SILENT_DB } from "./autoLevel";

export interface MicMeter {
  /** The microphone's latest loudness, dBFS; SILENT_DB while there is no mic (denied, not yet open). */
  read(): number;
}

/**
 * The page capture graph's loudness meter for the voice pill, read once per animation frame
 * (no React state). Holds the shared capture only while `active`; a refusal leaves the pill as
 * a resting braid rather than an error.
 */
export function useMicMeter(active: boolean): MicMeter {
  const capture = useRef<Capture | null>(null);

  useEffect(() => {
    if (!active || !isCaptureSupported()) return;
    let closed = false;
    acquireCapture()
      .then((c) => {
        if (!closed) capture.current = c;
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      capture.current = null;
      releaseCapture();
    };
  }, [active]);

  return useMemo(() => ({ read: () => capture.current?.meterDb() ?? SILENT_DB }), []);
}
