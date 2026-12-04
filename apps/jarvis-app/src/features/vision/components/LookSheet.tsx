import { useEffect, useState } from "react";
import { Sheet } from "../../../shared/ui/Sheet";
import { Button } from "../../../shared/ui/Button";
import { toast } from "../../../shared/toast/toast";
import { addAttachment, attachmentsStore, MAX_ATTACHMENTS } from "../attachmentsStore";
import { cameraStateText, useCamera } from "../hooks/useCamera";
import { captureSnapshot } from "../snapshot";

/** Point the camera, capture one frame, attach it to the next message. */
export function LookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const camera = useCamera();
  const [busy, setBusy] = useState(false);
  const full = attachmentsStore.use().length >= MAX_ATTACHMENTS;

  useEffect(() => {
    if (open) void camera.start();
    else camera.stop();
  }, [open, camera.start, camera.stop]);

  async function capture() {
    const video = camera.videoRef.current;
    if (!video) return;
    setBusy(true);
    try {
      const { attachment, blob } = await captureSnapshot(video);
      addAttachment({ id: crypto.randomUUID(), attachment, previewUrl: URL.createObjectURL(blob) });
      toast("Snapshot attached to your next message", "success");
      onClose();
    } catch {
      toast("Couldn't take a snapshot", "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Look" description="Attach what the camera sees to your next message.">
      <div className="flex flex-col gap-3 p-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-surface-2">
          <video ref={camera.videoRef} playsInline muted className="size-full object-cover" aria-label="Camera preview" />
          {camera.state !== "live" ? (
            <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">{cameraStateText[camera.state]}</p>
          ) : null}
        </div>
        <Button variant="primary" className="w-full" onClick={() => void capture()} disabled={camera.state !== "live" || full} loading={busy}>
          {full ? `Up to ${MAX_ATTACHMENTS} images per message` : "Capture"}
        </Button>
        <p className="text-sm text-muted">The image is sent to your computer only when you send the message.</p>
      </div>
    </Sheet>
  );
}
