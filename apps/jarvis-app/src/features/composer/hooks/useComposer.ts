import { useCallback, useEffect, useRef, useState } from "react";
import type { Attachment } from "@superskill/protocol";
import { ApiError, newIdempotencyKey } from "../../../shared/api";
import { HTTP_TOO_MANY } from "../../../shared/api/errors";
import { onReconnected } from "../../live/reconnected";

export interface ComposerPayload {
  prompt: string;
  source: "text" | "voice";
  attachments?: Attachment[];
  /** Files from the Library sent as context. */
  libraryFileIds?: string[];
}
export type ComposerSubmit = (payload: ComposerPayload, idempotencyKey: string) => Promise<unknown>;

function submitErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) return "Couldn't send. Try again.";
  if (err.isNetwork) return "No connection. Kept as a draft: it sends by itself when you're back online.";
  if (err.code === "workspace_not_allowed") return "That project isn't allowed on the computer anymore.";
  if (err.status === HTTP_TOO_MANY) return "Too many requests right now. Try again in a moment.";
  return err.message;
}

const readDraft = (key?: string) => (key ? (sessionStorage.getItem(key) ?? "") : "");

/** Draft text kept per screen for the browser session (survives navigation, not a new tab). */
function useSessionDraft(draftKey?: string) {
  const [text, setText] = useState(() => readDraft(draftKey));
  useEffect(() => {
    if (draftKey) sessionStorage.setItem(draftKey, text);
  }, [text, draftKey]);
  return [text, setText] as const;
}

const appendPhrase = (text: string, phrase: string) => (text && !/\s$/.test(text) ? `${text} ${phrase}` : `${text}${phrase}`);

/**
 * Composer state: draft, voice provenance, and an Idempotency-Key that stays the same while
 * the draft is unchanged, so retrying after a network error can never start the same task
 * twice, while an edited draft is a new request.
 */
export function useComposer({ submit, draftKey, routeVoice }: { submit: ComposerSubmit; draftKey?: string; routeVoice?: (t: string) => boolean }) {
  const [text, setText] = useSessionDraft(draftKey);
  const [usedVoice, setUsedVoice] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef(newIdempotencyKey());
  /** A send that failed for want of a network, to try again (same key) once the hub is back. */
  const waiting = useRef<{ attachments?: Attachment[]; decorate?: (prompt: string) => string; libraryFileIds?: string[] } | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const edit = useCallback(
    (value: string) => {
      setText(value);
      setError(null);
      // Edited: it's a new message now, sent when the person sends it.
      waiting.current = null;
      keyRef.current = newIdempotencyKey();
    },
    [setText],
  );

  /** A finished dictation phrase: an action phrase on an empty draft runs the action instead. */
  const addSpoken = useCallback(
    (phrase: string) => {
      if (!textRef.current.trim() && routeVoice?.(phrase)) return;
      setUsedVoice(true);
      setText((t) => appendPhrase(t, phrase));
      keyRef.current = newIdempotencyKey();
    },
    [routeVoice, setText],
  );

  const send = useCallback(
    async (attachments?: Attachment[], decorate?: (prompt: string) => string, libraryFileIds?: string[]) => {
      const typed = textRef.current.trim();
      const prompt = typed && decorate ? decorate(typed) : typed;
      if (!prompt || pending) return false;
      setPending(true);
      setError(null);
      try {
        await submit({ prompt, source: usedVoice ? "voice" : "text", attachments, ...(libraryFileIds?.length ? { libraryFileIds } : {}) }, keyRef.current);
        setText("");
        setUsedVoice(false);
        keyRef.current = newIdempotencyKey();
        return true;
      } catch (e) {
        setError(submitErrorText(e));
        if (e instanceof ApiError && e.isNetwork) waiting.current = { attachments, decorate, libraryFileIds };
        return false;
      } finally {
        setPending(false);
      }
    },
    [pending, submit, usedVoice, setText],
  );

  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const retry = () => {
      const w = waiting.current;
      if (!w) return;
      waiting.current = null;
      void sendRef.current(w.attachments, w.decorate, w.libraryFileIds);
    };
    const offReconnect = onReconnected(retry);
    window.addEventListener("online", retry);
    return () => {
      offReconnect();
      window.removeEventListener("online", retry);
    };
  }, []);

  return { text, edit, addSpoken, send, pending, error };
}
