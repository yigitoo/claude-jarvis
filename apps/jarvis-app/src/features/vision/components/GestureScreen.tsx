import { useMemo } from "react";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Switch } from "../../../shared/ui/Switch";
import { Notice } from "../../../shared/ui/Notice";
import { SectionLabel } from "../../../shared/ui/SectionLabel";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useActions } from "../../actions/hooks/useActions";
import { cameraStateText, useCamera } from "../hooks/useCamera";
import { useGestureBindings, useSaveGestureBindings } from "../hooks/useGestureBindings";
import { useGestureControl } from "../hooks/useGestureControl";
import { useGestureRecognizer } from "../hooks/useGestureRecognizer";
import { GestureBindingsEditor } from "./GestureBindingsEditor";
import { GestureLivePanel } from "./GestureLivePanel";

const recognizerText = { idle: "", loading: "Loading the on-device model…", ready: "", unavailable: "Gesture recognition isn't available in this browser." } as const;

/** Hand gestures -> computer actions, recognized on this device only. Camera off by default. */
export function GestureScreen() {
  const camera = useCamera("user");
  const bindings = useGestureBindings();
  const save = useSaveGestureBindings();
  const actions = useActions();
  const list = useMemo(() => save.variables ?? bindings.data ?? [], [save.variables, bindings.data]);
  const control = useGestureControl(list);
  const live = camera.state === "live";
  const recognizer = useGestureRecognizer(camera.videoRef, live, control.onFrame);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Gestures" backHref="/actions" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-4 wide:px-6">
          <section aria-label="Camera" className="flex flex-col gap-3">
            <Switch
              checked={camera.state !== "off"}
              onChange={(on) => (on ? void camera.start() : camera.stop())}
              label="Gesture control"
              description="Frames never leave this device. The camera turns off when you leave this screen or the app."
            />
            <div className="grid gap-4 sm:grid-cols-[240px_1fr] sm:items-center">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-surface-2">
                <video ref={camera.videoRef} playsInline muted aria-label="Camera preview" className="size-full -scale-x-100 object-cover" />
                {!live ? <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted">{cameraStateText[camera.state]}</p> : null}
              </div>
              {live ? (
                <div className="flex flex-col gap-2">
                  <GestureLivePanel view={control.view} actions={actions.data ?? []} />
                  {recognizerText[recognizer] ? <p className="text-sm text-muted">{recognizerText[recognizer]}</p> : null}
                </div>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="bindings-heading" className="flex flex-col gap-2">
            <SectionLabel id="bindings-heading">Bindings</SectionLabel>
            {bindings.isError ? <Notice tone="danger" title="Couldn't load gesture bindings">{bindings.error.message}</Notice> : null}
            {bindings.isPending ? (
              <Skeleton className="h-64 rounded-lg" />
            ) : (
              <GestureBindingsEditor bindings={list} actions={actions.data ?? []} onChange={(b) => save.mutate(b)} />
            )}
            <p className="text-sm text-muted">Hold a pose until the ring fills. After an action runs, gestures pause for two seconds.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
