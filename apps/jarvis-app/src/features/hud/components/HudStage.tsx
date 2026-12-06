import { Maximize2, X } from "lucide-react";
import type { CSSProperties } from "react";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { ArtifactBody } from "../../artifacts/components/ArtifactBody";
import { useArtifactContent, useArtifactList } from "../../artifacts/hooks/useArtifacts";
import { artifactRegistry } from "../../artifacts/registry";
import { hudStage, stageArtifact, unstageArtifact, vtName } from "../stage";
import { Bracketed, HudLabel } from "./HudInstruments";

const corner = "pointer-events-none absolute size-3 border-signal/60";

/** One artifact on the stage: an ember-cornered frame, its kind and title, and the live body. */
function StagePanel({ id, main, className }: { id: string; main: boolean; className?: string }) {
  const content = useArtifactContent(id);
  const artifact = content.data?.artifact;
  const reg = artifact ? artifactRegistry[artifact.kind] : null;
  const style = { "--vt": vtName("hud-art", id) } as CSSProperties;
  return (
    <section
      aria-label={artifact?.title ?? "Artifact"}
      style={style}
      className={cx("jv-vt relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-fg/10 bg-[oklch(0.165_0_0)]/95 shadow-[0_0_0_1px_oklch(1_0_0/0.02),0_24px_60px_-20px_oklch(0_0_0/0.8)]", className)}
    >
      <span aria-hidden="true" className={cx(corner, "top-0 left-0 border-t-2 border-l-2")} />
      <span aria-hidden="true" className={cx(corner, "top-0 right-0 border-t-2 border-r-2")} />
      <span aria-hidden="true" className={cx(corner, "bottom-0 left-0 border-b-2 border-l-2")} />
      <span aria-hidden="true" className={cx(corner, "right-0 bottom-0 border-r-2 border-b-2")} />
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-fg/8 pr-1.5 pl-4">
        {reg ? <reg.icon className="size-3.5 shrink-0 text-signal-text" strokeWidth={1.75} aria-hidden="true" /> : null}
        <span className="micro-label shrink-0 text-signal-text">{reg?.label ?? "…"}</span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{artifact?.title ?? ""}</h2>
        {artifact ? <span className="hidden shrink-0 font-mono text-[11px] text-subtle tabular-nums xl:inline">v{artifact.version}</span> : null}
        {!main ? (
          <button
            type="button"
            onClick={() => stageArtifact(id)}
            aria-label="Make this the main one"
            title="Make this the main one"
            className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-fg/8 pointer-fine:size-8 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
          >
            <Maximize2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => unstageArtifact(id)}
          aria-label="Close"
          title="Close"
          className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-fg/8 pointer-fine:size-8 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">{artifact ? <ArtifactBody artifact={artifact} /> : <Skeleton className="m-4 h-40 rounded-md" />}</div>
      {/* A side panel is a preview: a click anywhere on it brings it to the middle. */}
      {!main ? (
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => stageArtifact(id)} className="absolute inset-x-0 top-11 bottom-0 cursor-pointer bg-transparent" />
      ) : null}
    </section>
  );
}

/**
 * The middle of the HUD while artifacts are open: one fills it; two sit side by side; three
 * are one large and two stacked. A side one comes to the middle when clicked.
 */
export function HudStage({ ids }: { ids: readonly string[] }) {
  const n = ids.length;
  return (
    <div
      className={cx(
        "grid h-full min-h-0 gap-4",
        n === 2 && "grid-cols-2",
        n >= 3 && "grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] grid-rows-2",
      )}
    >
      {ids.map((id, i) => (
        <StagePanel key={id} id={id} main={i === 0} className={cx(n >= 3 && i === 0 && "row-span-2")} />
      ))}
    </div>
  );
}

/** The latest artifacts; a click puts one on the stage. */
export function ArtifactsPanel() {
  const list = useArtifactList(null);
  const stage = hudStage.use();
  const now = useNow(30_000);
  const items = (list.data ?? []).slice(0, 5);
  return (
    <Bracketed className="flex flex-col gap-2.5">
      <HudLabel>Artifacts</HudLabel>
      {items.length === 0 ? (
        <p className="text-xs text-muted">{list.isPending ? "…" : list.isError ? "Couldn't load." : "Nothing shown yet."}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((a) => {
            const { icon: Icon } = artifactRegistry[a.kind];
            const on = stage.includes(a.id);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => stageArtifact(a.id)}
                  aria-pressed={on}
                  className="-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-signal"
                >
                  <Icon className={cx("size-3.5 shrink-0", on ? "text-signal-text" : "text-muted")} strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{a.title}</span>
                  {on ? <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-signal" /> : null}
                  <span className="shrink-0 font-mono text-[11px] text-subtle tabular-nums">{shortAgo(a.updatedAt, now)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Bracketed>
  );
}
