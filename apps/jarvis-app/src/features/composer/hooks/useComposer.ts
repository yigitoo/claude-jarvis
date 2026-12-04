import { useCallback, useEffect, useRef, useState } from "react";
import type { Attachment } from "@superskill/protocol";
import { ApiError, newIdempotencyKey } from "../../../shared/api";
import { HTTP_TOO_MANY } from "../../../shared/api/errors";

export interface ComposerPayload {
  prompt: string;
  source: "text" | "voice";
  attachments?: Attachment[];
}
export type ComposerSubmit = (payload: ComposerPayload, idempotencyKey: string) => Promise<unknown>;

function submitErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return "Couldn't send. Try again.";
  if (err.isNetwork) return "Couldn't reach your computer. Your text is kept; send again when you're back online.";
  if (err.code === "workspace_not_allowed") return "That workspace isn't allowed on the computer anymore.";
  if (err.status === HTTP_TOO_MANY) return "Too many requests right now. Try again in a moment.";
  return err.message;
}

const readDraft = (key?: string) => (key ? (sessionStorage.getItem(key) ?? "") : "");

/**
 * Composer state: draft (kept per screen for the session), voice provenance, and an
 * Idempotency-Key that stays the same for the same draft, so retrying after a network
 * error can never start the same task twice.
 */
export function useComposer({ submit, draftKey, routeVoice }: { submit: ComposerSubmit; draftKey?: string; routeVoice?: (t: string) => boolean }) {
  const [text, setText] = useState(() => readDraft(draftKey));
  const [usedVoice, setUsedVoice] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newIdempotencyKey());
  const textRef = useRef(text);
  textRef.current = text;

  useEffect(() => {
    if (draftKey) sessionStorage.setItem(draftKey, text);
  }, [text, draftKey]);

  const edit = useCallback((value: string) => {
    setText(value);
    setError(null);
  }, []);

  /** A finished dictation phrase: an action phrase on an empty draft runs the action instead. */
  const addSpoken = useCallback(
    (phrase: string) => {
      if (!textRef.current.trim() && routeVoice?.(phrase)) return;
      setUsedVoice(true);
      setText((t) => (t && !/\s$/.test(t) ? `${t} ${phrase}` : `${t}${phrase}`));
    },
    [routeVoice],
  );

  const send = useCallback(
    async (attachments?: Attachment[]) => {
      const prompt = textRef.current.trim();
      if (!prompt || pending) return false;
      setPending(true);
      setError(null);
      try {
        await submit({ prompt, source: usedVoice ? "voice" : "text", attachments }, keyRef.current);
        setText("");
        setUsedVoice(false);
        keyRef.current = newIdempotencyKey();
        return true;
      } catch (e) {
        setError(submitErrorText(e));
        return false;
      } finally {
        setPending(false);
      }
    },
    [pending, submit, usedVoice],
  );

  return { text, edit, addSpoken, send, pending, error };
}
