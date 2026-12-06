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
  const create = (delegate: "GPU" | "CPU") =>
    GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_PATH, delegate },
      runningMode: "VIDEO",
      numHands: 1,
      // MediaPipe's defaults (0.5) drop a hand that turns a little; tracking holds it better.
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    });
  // WebGL in some webviews (WKWebView among them) can refuse the GPU delegate: CPU still works.
  return create("GPU").catch(() => create("CPU"));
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
    let lastVideoTime = -1;
    let cancelled = false;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const video = videoRef.current;
      const r = recognizer.current;
      if (!r || !video || video.readyState < 2 || now - last < FRAME_INTERVAL_MS) return;
      // Same camera frame as last time: nothing new to recognize.
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      last = now;
      let top;
      try {
        top = r.recognizeForVideo(video, now).gestures[0]?.[0];
      } catch {
        return; // a dropped frame (e.g. the video resized); the next one usually works
      }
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
