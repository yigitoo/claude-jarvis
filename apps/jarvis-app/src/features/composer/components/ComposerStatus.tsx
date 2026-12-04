/** Live hint under the composer: listening state, mic problems, send errors. */
export function ComposerStatus({ id, listening, message, error }: { id: string; listening: boolean; message: string | null; error: string | null }) {
  return (
    <div id={id} aria-live="polite" className="px-0.5">
      {listening ? <p className="text-sm text-signal-text">Listening… speak, then tap the mic or send.</p> : null}
      {message && !listening ? <p className="text-sm text-muted">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
