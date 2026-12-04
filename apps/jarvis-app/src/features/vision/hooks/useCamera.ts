import { useCallback, useEffect, useRef, useState } from "react";
import { usePageVisible } from "../../../shared/hooks/usePageVisible";

export type CameraState = "off" | "starting" | "live" | "denied" | "unavailable" | "error";

/** Front camera on desktop (you're facing it), back camera on phones (you point it at things). */
export function preferredFacing(): "user" | "environment" {
  return window.matchMedia("(pointer: coarse)").matches ? "environment" : "user";
}

function stateFromError(e: unknown): CameraState {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "unavailable";
  return "error";
}

/**
 * getUserMedia bound to a <video>. Off until start(); stops when the page is hidden or the
 * component unmounts, so the camera light never stays on behind your back.
 */
export function useCamera(facing: "user" | "environment" = preferredFacing()) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("off");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("off");
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setState("unavailable");
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      setState("live");
    } catch (e) {
      setState(stateFromError(e));
    }
  }, [facing]);

  // The camera never runs in the background, and stops when the screen goes away.
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) stop();
  }, [visible, stop]);
  useEffect(() => stop, [stop]);

  return { videoRef, state, start, stop };
}

export const cameraStateText: Record<CameraState, string> = {
  off: "Camera is off.",
  starting: "Starting camera…",
  live: "Camera on.",
  denied: "Camera access is blocked. Allow it in your browser's site settings.",
  unavailable: "No camera available here (or this page isn't on HTTPS).",
  error: "The camera couldn't start.",
};
