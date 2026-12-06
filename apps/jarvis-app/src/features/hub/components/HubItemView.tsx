import { Suspense, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Download, X } from "lucide-react";
import { Button } from "../../../shared/ui/Button";
import type { ArtifactContent, HubItem } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { IconButton } from "../../../shared/ui/IconButton";
import { Loader } from "../../../shared/ui/Loader";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { artifactRegistry } from "../../artifacts/registry";
import { FileIcon } from "../../code/fileIcons";
import { BytesViewer } from "../../viewers/FileViewer";
import { viewerKind } from "../../viewers/kind";
import { fileSize, useHubItem, useMe, useUnshare } from "../useHub";

const TEXT_MAX = 512 * 1024;

/** One Hub item opened: a memory page, an artifact or a file, read as whoever shared it. */
export function HubItemView({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useHubItem(id);
  const me = useMe();
  const unshare = useUnshare();
  const item = detail.data?.item;
  const mine = !!item && me.data?.user.id === item.by;
  const takeOff = () =>
    item &&
    deleteAfterConfirm({ title: `Take “${item.title}” off the Hub?`, description: "The others can't open it any more. Your own copy stays.", confirmLabel: "Take off" }, () =>
      unshare.mutate(item.id, { onSuccess: onClose }),
    );

  return (
    <section aria-label={item?.title ?? "Hub item"} className="flex h-full min-h-0 flex-col bg-bg">
      <header data-tauri-drag-region className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line pr-1 pl-4 wide:gap-2 wide:pr-2 wide:pl-5">
        <div className="min-w-0 flex-1 py-2">
          <h2 className="truncate text-[15px] leading-tight font-semibold tracking-tight wide:text-base">{item?.title ?? " "}</h2>
          {item ? <p className="mt-0.5 truncate text-xs text-muted">Shared by {item.byName}</p> : null}
        </div>
        {item?.kind === "file" ? <DownloadButton item={item} /> : null}
        {mine ? (
          <Button size="sm" variant="ghost" loading={unshare.isPending} onClick={takeOff}>
            Take off
          </Button>
        ) : null}
        <IconButton label="Close" onClick={onClose}>
          <X className="size-5 pointer-fine:size-4.5" aria-hidden="true" />
        </IconButton>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {detail.isError ? (
          <div className="p-5">
            <Notice tone="danger" title="Couldn't open this">{detail.error.message}</Notice>
          </div>
        ) : !detail.data || !item ? (
          <Skeleton className="m-5 h-48 rounded-lg" />
        ) : item.kind === "doc" ? (
          <Markdown source={detail.data.markdown ?? ""} wikilinks={false} className="page-x w-full py-6" />
        ) : item.kind === "artifact" && detail.data.artifact ? (
          <HubArtifact itemId={item.id} content={detail.data.artifact} />
        ) : (
          <HubFile item={item} />
        )}
      </div>
    </section>
  );
}

/**
 * An artifact from someone else's chat. Its renderer asks for HTML by the artifact's own id, which
 * is the owner's; the Hub hands the same page over, so it is put where the renderer looks.
 */
function HubArtifact({ itemId, content }: { itemId: string; content: ArtifactContent }) {
  const qc = useQueryClient();
  const { artifact } = content;
  const html = artifact.kind === "html";
  const [ready, setReady] = useState(!html);
  useEffect(() => {
    if (!html) return;
    const ctl = new AbortController();
    void api
      .hubItemRaw(itemId, ctl.signal)
      .then((bytes) => {
        qc.setQueryData(["artifacts", "html", artifact.id, artifact.version], new TextDecoder().decode(bytes));
        setReady(true);
      })
      .catch(() => setReady(true));
    return () => ctl.abort();
  }, [html, itemId, artifact.id, artifact.version, qc]);
  const { Renderer } = artifactRegistry[artifact.kind];
  if (!ready) return <Skeleton className="m-5 h-48 rounded-lg" />;
  return (
    <Suspense fallback={<Skeleton className="m-5 h-48 rounded-lg" />}>
      <Renderer artifact={artifact} content={content.content} />
    </Suspense>
  );
}

const useRaw = (item: HubItem) => useQuery({ queryKey: ["hub", "raw", item.id], queryFn: ({ signal }) => api.hubItemRaw(item.id, signal), staleTime: Infinity, gcTime: 60_000 });

/** A shared file: pictures, PDFs, sheets and documents in their viewer, short text as text, the rest to download. */
function HubFile({ item }: { item: HubItem }) {
  const kind = viewerKind(item.title);
  const small = (item.size ?? 0) <= TEXT_MAX;
  const raw = useRaw(item);
  if (raw.isPending) return <div className="flex h-40 items-center justify-center"><Loader /></div>;
  if (raw.isError) return <div className="p-5"><Notice tone="danger" title="Couldn't load the file">{raw.error.message}</Notice></div>;
  if (kind) return <BytesViewer data={raw.data} path={item.title} kind={kind} />;
  const text = small ? decodeText(raw.data) : null;
  if (text !== null && /\.(md|markdown)$/i.test(item.title)) return <Markdown source={text} wikilinks={false} className="page-x w-full py-6" />;
  if (text !== null) return <pre className="page-x py-5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-fg">{text}</pre>;
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <FileIcon name={item.title} className="size-10" />
      <p className="text-sm text-muted">{item.size !== undefined ? fileSize(item.size) : null} · no preview for this kind of file</p>
      <DownloadButton item={item} labelled />
    </div>
  );
}

/** Text only when it decodes cleanly and has no NUL bytes (so a binary file isn't shown as noise). */
function decodeText(data: ArrayBuffer): string | null {
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(data);
    return s.includes("\u0000") ? null : s;
  } catch {
    return null;
  }
}

function DownloadButton({ item, labelled }: { item: HubItem; labelled?: boolean }) {
  const save = async () => {
    const bytes = await api.hubItemRaw(item.id);
    const url = URL.createObjectURL(new Blob([bytes]));
    const a = document.createElement("a");
    a.href = url;
    a.download = item.title;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  if (labelled)
    return (
      <button type="button" onClick={() => void save()} className="pressable inline-flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm font-medium ring-1 ring-line hover:bg-surface-3">
        <Download className="size-4" aria-hidden="true" /> Download
      </button>
    );
  return (
    <IconButton label="Download" onClick={() => void save()}>
      <Download className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
    </IconButton>
  );
}

export const kindIcon = (item: HubItem) => (item.kind === "doc" ? BookOpen : item.kind === "artifact" && item.artifactKind && item.artifactKind in artifactRegistry ? artifactRegistry[item.artifactKind as keyof typeof artifactRegistry].icon : null);
