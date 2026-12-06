import { useEffect, useMemo } from "react";
import { readJson, writeJson } from "../../../shared/lib/storage";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Switch } from "../../../shared/ui/Switch";
import { Notice } from "../../../shared/ui/Notice";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useActions } from "../../actions/hooks/useActions";
import { cameraStateText, useCamera } from "../hooks/useCamera";
import { useGestureBindings, useSaveGestureBindings } from "../hooks/useGestureBindings";
import { useGestureControl } from "../hooks/useGestureControl";
import { useGestureRecognizer } from "../hooks/useGestureRecognizer";
import { GestureBindingsEditor } from "./GestureBindingsEditor";
import { GestureLivePanel } from "./GestureLivePanel";

/** Remembered: once on, gesture control starts by itself every time you open this screen. */
const ON_KEY = "jarvis.gestures.on";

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
  // Turn the camera back on when this screen opens if it was left on (once, on mount).
  const { start } = camera;
  useEffect(() => {
    if (readJson<boolean>(ON_KEY, false)) void start();
  }, [start]);
  const toggle = (on: boolean) => {
    writeJson(ON_KEY, on);
    if (on) void camera.start();
    else camera.stop();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Gestures" backHref="/settings" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x flex w-full flex-col gap-8 pt-4 pb-8">
          <section aria-label="Camera" className="flex flex-col gap-4">
            <Switch
              checked={camera.state !== "off"}
              onChange={toggle}
              label="Gesture control"
              description="Stays on whenever you open this screen. Frames never leave this device; the camera stops when you leave."
            />
            <div className="grid gap-4 rounded-lg bg-surface p-3 shadow-card sm:grid-cols-[260px_1fr] sm:items-center sm:gap-5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-surface-2">
                <video ref={camera.videoRef} playsInline muted aria-label="Camera preview" className="size-full -scale-x-100 object-cover" />
                {!live ? <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted">{cameraStateText[camera.state]}</p> : null}
              </div>
              {live ? (
                <div className="flex flex-col gap-2 px-1 pb-1 sm:p-0">
                  <GestureLivePanel view={control.view} actions={actions.data ?? []} />
                  {recognizerText[recognizer] ? <p className="text-sm text-muted">{recognizerText[recognizer]}</p> : null}
                </div>
              ) : (
                <ol className="flex flex-col gap-2.5 px-1 pb-1 text-sm text-muted sm:p-0">
                  {["Turn on gesture control above.", "Show one hand, about an arm's length away, in good light.", "Hold a bound pose until the ring fills."].map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-medium text-fg tabular-nums ring-1 ring-line">
                        {i + 1}
                      </span>
                      <span className="pt-px">{step}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          <section aria-labelledby="bindings-heading" className="flex flex-col gap-3">
            <SectionHeader id="bindings-heading">Bindings</SectionHeader>
            {bindings.isError ? <Notice tone="danger" title="Couldn't load gesture bindings">{bindings.error.message}</Notice> : null}
            {bindings.isPending ? (
              <Skeleton className="h-64 rounded-lg" />
            ) : (
              <GestureBindingsEditor bindings={list} actions={actions.data ?? []} onChange={(b) => save.mutate(b)} />
            )}
            <p className="px-1 text-sm text-muted">Hold a pose until the ring fills. After an action runs, gestures pause for two seconds.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
