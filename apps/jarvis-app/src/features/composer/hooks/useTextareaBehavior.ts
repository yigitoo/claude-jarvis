import { useEffect, type KeyboardEvent, type RefObject } from "react";
import { prefersFinePointer } from "../../../shared/hooks/useMediaQuery";
import { useComposerFocusRequests } from "../focusRequest";

/** Grow with the text up to maxHeight, then scroll. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, text: string, maxHeight: number) {
  useEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, maxHeight)}px`;
  }, [ref, text, maxHeight]);
}

/**
 * Focus on mount with a mouse/trackpad (not on touch, where it would pop the keyboard), and
 * on every explicit request (desktop shortcut, HUD shown), touch included.
 */
export function useComposerAutoFocus(ref: RefObject<HTMLTextAreaElement | null>, enabled: boolean) {
  const requests = useComposerFocusRequests();
  useEffect(() => {
    if (enabled && prefersFinePointer()) ref.current?.focus();
  }, [ref, enabled]);
  useEffect(() => {
    if (enabled && requests > 0) ref.current?.focus();
  }, [ref, enabled, requests]);
}

/** Enter sends everywhere, phone keyboards included; Shift+Enter adds a new line. */
export function sendOnEnter(e: KeyboardEvent<HTMLTextAreaElement>, send: () => void) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.shiftKey) return;
  e.preventDefault();
  send();
}
