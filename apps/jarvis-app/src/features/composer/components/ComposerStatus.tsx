/** Live hint at the top of the composer card (above the buttons, so they never move): dictation state, mic problems, send errors. */
export function ComposerStatus({ id, listening, holding = false, transcribing = false, message, error }: { id: string; listening: boolean; holding?: boolean; transcribing?: boolean; message: string | null; error: string | null }) {
  return (
    <div id={id} aria-live="polite" className="px-3 pt-1 empty:hidden">
      {listening ? <p className="text-xs text-signal-text">{holding ? "Listening. Let go to send." : "Listening. Tap the mic again or send."}</p> : null}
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
