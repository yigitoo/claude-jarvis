/** Live hint under the composer: dictation state, mic problems, send errors. */
export function ComposerStatus({ id, listening, transcribing = false, message, error }: { id: string; listening: boolean; transcribing?: boolean; message: string | null; error: string | null }) {
  return (
    <div id={id} aria-live="polite" className="px-4 empty:hidden">
      {listening ? <p className="text-xs text-signal-text">Listening. Speak, then tap the mic or send.</p> : null}
      {transcribing ? <p className="text-xs text-muted">Writing down what you said.</p> : null}
      {message && !listening && !transcribing ? <p className="text-xs text-muted">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
