import { useEffect, useRef, useState, type RefObject } from "react";
import type { GestureRecognizer } from "@mediapipe/tasks-vision";

/** Served by the app itself (scripts/vendor-mediapipe.mjs): no CDN at runtime. */
const WASM_BASE = "/vendor/mediapipe/wasm";
const MODEL_PATH = "/vendor/mediapipe/gesture_recognizer.task";
/** ~15 fps is plenty for held poses and keeps phones cool. */
const FRAME_INTERVAL_MS = 1000 / 15;

export type RecognizerState = "idle" | "loading" | "ready" | "unavailable";
export interface RecognizedFrame {
  gesture: string | null;
  score: number;
  t: number;
}

async function createRecognizer(): Promise<GestureRecognizer> {
  const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  return GestureRecognizer.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate: "GPU" },
    runningMode: "VIDEO",
    numHands: 1,
  });
}

/**
 * Runs MediaPipe's gesture recognizer on-device over a live <video>. Frames never leave the
 * device. Calls onFrame at ~15 fps while `active`; the model loads lazily on first use.
 */
export function useGestureRecognizer(videoRef: RefObject<HTMLVideoElement | null>, active: boolean, onFrame: (f: RecognizedFrame) => void): RecognizerState {
  const [state, setState] = useState<RecognizerState>("idle");
  const recognizer = useRef<GestureRecognizer | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = 0;
    let cancelled = false;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const video = videoRef.current;
      const r = recognizer.current;
      if (!r || !video || video.readyState < 2 || now - last < FRAME_INTERVAL_MS) return;
      last = now;
      const top = r.recognizeForVideo(video, now).gestures[0]?.[0];
      const gesture = top && top.categoryName !== "None" ? top.categoryName : null;
      onFrameRef.current({ gesture, score: top?.score ?? 0, t: now });
    };

    (async () => {
      if (!recognizer.current) {
        setState("loading");
        try {
          recognizer.current = await createRecognizer();
        } catch {
          if (!cancelled) setState("unavailable");
          return;
        }
      }
      if (cancelled) return;
      setState("ready");
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [active, videoRef]);

  useEffect(() => () => recognizer.current?.close(), []);
  return state;
}
