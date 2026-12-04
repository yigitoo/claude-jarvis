import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { readJson, writeJson } from "../lib/storage";

const MIN = 0.3;
const MAX = 0.7;
const KEY_STEP = 0.05;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

/** Drag/keyboard state for a two-pane split, persisted per storage key. */
export function useSplitRatio(storageKey: string, initial = 0.5) {
  const [ratio, setRatio] = useState(() => clamp(readJson(storageKey, initial)));
  const container = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const commit = useCallback(
    (v: number) => {
      const next = clamp(v);
      setRatio(next);
      writeJson(storageKey, next);
    },
    [storageKey],
  );

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const box = container.current?.getBoundingClientRect();
    if (!dragging.current || !box) return;
    commit((e.clientX - box.left) / box.width);
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowLeft") commit(ratio - KEY_STEP);
    else if (e.key === "ArrowRight") commit(ratio + KEY_STEP);
    else return;
    e.preventDefault();
  };

  return { ratio, container, handle: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown }, min: MIN, max: MAX };
}
