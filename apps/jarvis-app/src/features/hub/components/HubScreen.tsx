import { useRef, useState } from "react";
import { Share2, Upload, Users } from "lucide-react";
import type { HubItem } from "@superskill/protocol";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { FullscreenDialog } from "../../../shared/ui/FullscreenDialog";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { FileIcon } from "../../code/fileIcons";
import { fileSize, useHubActivity, useHubItems, useShareFile } from "../useHub";
import { HubItemView, kindIcon } from "./HubItemView";

const KIND_LABEL: Record<HubItem["kind"], string> = { doc: "Memory page", artifact: "Artifact", file: "File" };

/** What the people on this Jarvis chose to share, and what everyone has been doing. */
export function HubScreen() {
  const items = useHubItems();
  const activity = useHubActivity();
  const upload = useShareFile();
  const picker = useRef<HTMLInputElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const now = useNow(30_000);
  const needle = q.trim().toLocaleLowerCase();
  const shown = (items.data ?? []).filter((i) => !needle || i.title.toLocaleLowerCase().includes(needle) || i.byName.toLocaleLowerCase().includes(needle));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader
        title="Hub"
        backHref={null}
        find={{ label: "Search the Hub", placeholder: "Search the Hub", value: q, onChange: setQ }}
        actions={
          <Button size="sm" onClick={() => picker.current?.click()} disabled={upload.pending}>
            <Upload className="size-4" aria-hidden="true" /> Share a file
          </Button>
        }
      />
      <input
        ref={picker}
        type="file"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void upload.share(f);
        }}
      />
      <div className="page-x min-h-0 flex-1 overflow-y-auto pt-4 pb-8 [--page-w:64rem]">
        <div className="grid gap-8 wide:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-label="Shared">
            <SectionHeader count={items.data?.length}>Shared</SectionHeader>
            {items.isError ? (
              <Notice tone="danger" title="Couldn't load the Hub" action={<Button size="sm" onClick={() => void items.refetch()}>Try again</Button>}>{items.error.message}</Notice>
            ) : items.isPending ? (
              <Skeleton className="h-40 rounded-lg" />
            ) : shown.length === 0 ? (
              needle ? (
                <EmptyState icon={Share2} title={`Nothing matches “${q.trim()}”`} compact />
              ) : (
                <EmptyState icon={Users} title="Nothing shared yet">
                  Share a file here, or use “Share to Hub” on an artifact or a memory page. Everyone on this Jarvis can open it; only you can take it off.
                </EmptyState>
              )
            ) : (
              <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg bg-surface ring-1 ring-line">
                {shown.map((i) => (
                  <li key={i.id}>
                    <HubRow item={i} now={now} selected={i.id === openId} onOpen={() => setOpenId(i.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label="Activity">
            <SectionHeader>Activity</SectionHeader>
            {activity.isPending ? (
              <Skeleton className="h-24 rounded-lg" />
            ) : !activity.data?.length ? (
              <p className="text-sm text-muted">Shares, shared projects and team memory saves show up here.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {activity.data.slice(0, 40).map((a, n) => (
                  <li key={`${a.at}-${n}`} className="text-sm leading-snug">
                    <span className="font-medium text-fg">{a.byName}</span> <span className="text-muted">{a.text}</span>
                    <time dateTime={a.at} className="block text-xs text-subtle tabular-nums">{shortAgo(a.at, now)}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
      {openId ? <HubItemDialog id={openId} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

function HubRow({ item, now, selected, onOpen }: { item: HubItem; now: number; selected: boolean; onOpen: () => void }) {
  const Icon = kindIcon(item);
  return (
    <button type="button" onClick={onOpen} aria-current={selected ? "true" : undefined} className={cx("pressable flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2", selected && "bg-surface-2")}>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 ring-1 ring-line/60">
        {Icon ? <Icon className="size-4.5 text-muted" strokeWidth={1.5} /> : <FileIcon name={item.title} className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{item.title}</span>
        <span className="micro-label mt-0.5 flex items-center gap-1.5">
          <span>{KIND_LABEL[item.kind]}</span>
          {item.size !== undefined ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{fileSize(item.size)}</span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="truncate">{item.byName}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={item.createdAt}>{shortAgo(item.createdAt, now)}</time>
        </span>
      </span>
    </button>
  );
}

/** Phones: full screen. Desktop: a large popup over the page, like an artifact. */
function HubItemDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const desktop = useIsWide();
  if (!desktop)
    return (
      <FullscreenDialog label="Hub item" onClose={onClose}>
        <HubItemView id={id} onClose={onClose} />
      </FullscreenDialog>
    );
  return <HubPopup id={id} onClose={onClose} />;
}

function HubPopup({ id, onClose }: { id: string; onClose: () => void }) {
  const { ref, onCancel } = useModalDialog(true, onClose);
  return (
    <dialog ref={ref} aria-label="Hub item" onCancel={onCancel} className="jv-sheet bg-transparent">
      <div className="flex h-full items-center justify-center p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="jv-sheet-panel flex h-[min(56rem,90vh)] w-[min(76rem,92vw)] flex-col overflow-hidden rounded-xl bg-surface shadow-float ring-1 ring-line-strong/60">
          <HubItemView id={id} onClose={onClose} />
        </div>
      </div>
    </dialog>
  );
}
