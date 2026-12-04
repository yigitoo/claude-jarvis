import { useEffect, useMemo, useRef } from "react";
import { acquireMic, isMicStreamSupported, releaseMic } from "../micStream";
import { spectrumToLevels, voiceBins } from "./dotGrid";

/** 256 frequency bins: ~94 Hz each at 48 kHz, plenty for 24 mirrored bands. */
const FFT_SIZE = 512;
/** Analyser dB window mapped to 0..255; speech at arm's length lands in the upper half. */
const DECIBELS = { min: -90, max: -25 } as const;
const ANALYSER_SMOOTHING = 0.5;

export interface MicLevels {
  /** Fills `out` with the current column levels. False while there is no mic (denied, not yet open). */
  read(out: Float32Array): boolean;
}

/**
 * Live per-column mic levels for the voice pill, read once per animation frame (no React state,
 * no re-render). Holds the page's shared mic stream only while `active`; a refusal leaves the
 * pill as an idle line rather than an error.
 */
export function useMicLevels(active: boolean): MicLevels {
  const reader = useRef<MicLevels["read"] | null>(null);

  useEffect(() => {
    if (!active || !isMicStreamSupported()) return;
    let closed = false;
    let ctx: AudioContext | null = null;
    acquireMic()
      .then((stream) => {
        if (closed) return;
        ctx = new AudioContext();
        // Analysis only, nothing is played; a capturing page may resume without a gesture.
        void ctx.resume().catch(() => undefined);
        const analyser = Object.assign(ctx.createAnalyser(), {
          fftSize: FFT_SIZE,
          minDecibels: DECIBELS.min,
          maxDecibels: DECIBELS.max,
          smoothingTimeConstant: ANALYSER_SMOOTHING,
        });
        ctx.createMediaStreamSource(stream).connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        const range = voiceBins(ctx.sampleRate, analyser.frequencyBinCount);
        reader.current = (out) => {
          analyser.getByteFrequencyData(bins);
          spectrumToLevels(bins, range, out);
          return true;
        };
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      reader.current = null;
      void ctx?.close().catch(() => undefined);
      releaseMic();
    };
  }, [active]);

  return useMemo(() => ({ read: (out) => reader.current?.(out) ?? false }), []);
}
