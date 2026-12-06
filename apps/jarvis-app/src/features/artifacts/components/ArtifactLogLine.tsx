import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { cx } from "../../../shared/lib/cx";
import { Loader } from "../../../shared/ui/Loader";
import { Menu } from "../../../shared/ui/Menu";
import { toast, toastError } from "../../../shared/toast/toast";
import { ARTIFACT_FORMATS, artifactText, fileName, saveText, type ArtifactFormat } from "../exportArtifact";
import { artifactRegistry } from "../registry";
import { openArtifact } from "../uiStore";
import { ArtifactPreview } from "./ArtifactPreview";

const THUMB = { width: 76, height: 64 };

/** A page peeking out of a second one behind it, as Claude shows a document; an icon tile for the rest. */
function Thumb({ artifact }: { artifact: Artifact }) {
  const { icon: Icon } = artifactRegistry[artifact.kind];
  return (
    <span aria-hidden="true" className="relative block shrink-0" style={{ width: THUMB.width + 8, height: THUMB.height + 6 }}>
      <span className="absolute top-1.5 left-0 rounded-md bg-surface-3 ring-1 ring-line" style={THUMB} />
      <span className="absolute top-0 left-2 overflow-hidden rounded-md shadow-card">
        {artifact.kind === "html" ? (
          <ArtifactPreview artifact={artifact} page={THUMB} />
        ) : (
          <span className="flex items-center justify-center bg-surface-2 ring-1 ring-line/60" style={THUMB}>
            <Icon className="size-6 text-muted" strokeWidth={1.5} />
          </span>
        )}
      </span>
    </span>
  );
}

/** An artifact the task produced: its card in the thread. Open it, or save it as a file. */
export function ArtifactLogLine({ artifact }: { artifact: Artifact }) {
  const { label } = artifactRegistry[artifact.kind];
  const formats = ARTIFACT_FORMATS[artifact.kind];
  const main = formats[0]!;
  const [busy, setBusy] = useState(false);

  const download = async (f: ArtifactFormat) => {
    setBusy(true);
    try {
      const [c, html] = await Promise.all([api.getArtifact(artifact.id), artifact.kind === "html" ? api.viewArtifactHtml(artifact.id) : Promise.resolve(undefined)]);
      const name = fileName(artifact.title, f.ext);
      saveText(artifactText(artifact.kind, f.id, c.content, html), name, f.mime);
      toast(`Saved ${name}`, "neutral", { description: "In your Downloads folder" });
    } catch (e) {
      toastError("Couldn't download it", e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface/40 p-3 ring-1 ring-line-strong transition-colors hover:bg-surface">
      <button type="button" onClick={() => openArtifact(artifact.id)} className="pressable flex min-w-0 flex-1 items-center gap-4 text-left">
        <Thumb artifact={artifact} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[15px] font-medium text-fg">{artifact.title}</span>
          <span className="truncate text-sm text-muted">
            {label} · {main.label}
            {artifact.version > 1 ? ` · v${artifact.version}` : ""}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center rounded-lg bg-surface-2 ring-1 ring-line">
        <button
          type="button"
          onClick={() => void download(main)}
          disabled={busy}
          aria-label={`Download ${artifact.title} as ${main.label}`}
          className={cx("pressable inline-flex h-11 items-center gap-2 rounded-l-lg px-3.5 text-sm font-medium text-fg hover:bg-surface-3 disabled:opacity-60 pointer-fine:h-9", formats.length === 1 && "rounded-r-lg")}
        >
          {busy ? <Loader className="size-4" /> : <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          <span className="max-[420px]:sr-only">Download</span>
        </button>
        {formats.length > 1 ? (
          <Menu
            label={`More formats for ${artifact.title}`}
            placement="down"
            items={formats.map((f) => ({ label: `Download as ${f.label}`, icon: Download, onSelect: () => void download(f) }))}
            trigger={<ChevronDown className="size-4" strokeWidth={2} aria-hidden="true" />}
            triggerClassName="pressable inline-flex h-11 w-9 items-center justify-center rounded-r-lg border-l border-line text-muted hover:bg-surface-3 hover:text-fg pointer-fine:h-9"
          />
        ) : null}
      </div>
    </div>
  );
}
