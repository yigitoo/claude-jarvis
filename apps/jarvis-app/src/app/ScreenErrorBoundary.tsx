import { Component, type ReactNode } from "react";
import { Button } from "../shared/ui/Button";
import { goBack } from "../shared/lib/history";
import { navigate } from "wouter/use-hash-location";

const isChunkError = (e: unknown) => e instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(e.message);

/**
 * One screen failing never blanks the app: the sidebar and the rest keep working, and this
 * offers the way back. A missing code chunk (the app was updated while open) reloads once.
 * Reset by `resetKey` (the location), so navigating away clears it.
 */
export class ScreenErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (isChunkError(error) && reloadOnce()) return;
    console.error(error);
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const updated = isChunkError(error);
    return (
      <div role="alert" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-2 px-6 py-16">
        <h1 className="text-lg font-semibold">{updated ? "Jarvis was updated" : "This screen hit a problem"}</h1>
        <p className="text-sm text-muted">
          {updated ? "Reload to get the new version. Nothing you did is lost." : error instanceof Error ? error.message : String(error)}
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => goBack(navigate)}>
            Back
          </Button>
          <Button variant="primary" onClick={() => location.reload()}>
            Reload
          </Button>
        </div>
      </div>
    );
  }
}

/** Reload at most once a minute for a missing chunk, so a real outage can't loop. */
export function reloadOnce(): boolean {
  const k = "jarvis.chunkReloadAt";
  const last = Number(sessionStorage.getItem(k) ?? 0);
  if (Date.now() - last < 60_000) return false;
  sessionStorage.setItem(k, String(Date.now()));
  location.reload();
  return true;
}
