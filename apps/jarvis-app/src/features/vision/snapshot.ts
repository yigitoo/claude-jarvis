import type { Attachment } from "@superskill/protocol";

/** Long side cap for vision input (larger images cost tokens without helping the model). */
export const MAX_SNAPSHOT_SIDE = 1568;
const JPEG_QUALITY = 0.85;

export function fitWithin(width: number, height: number, max = MAX_SNAPSHOT_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/** Grab the current video frame as a downscaled JPEG attachment. */
export async function captureSnapshot(video: HTMLVideoElement, caption = "Camera snapshot"): Promise<{ attachment: Attachment; blob: Blob }> {
  const size = fitWithin(video.videoWidth, video.videoHeight);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(video, 0, 0, size.width, size.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Snapshot failed"))), "image/jpeg", JPEG_QUALITY),
  );
  return { blob, attachment: { kind: "image", mediaType: "image/jpeg", dataBase64: await blobToBase64(blob), caption } };
}
