import { Markdown } from "../../../shared/ui/Markdown";
import { MainLink } from "../../desktop/components/MainLink";
import { useTaskList } from "../../tasks/hooks/useTasks";
import { StatusGlyph } from "../../tasks/components/StatusGlyph";
import { statusLabel } from "../../tasks/labels";

/** The newest task in the workspace, with its result. */
export function LastResult({ workspaceId }: { workspaceId: string | null }) {
  const tasks = useTaskList(workspaceId);
  const last = tasks.data?.items[0];
  if (!last) {
    const text = tasks.isPending ? "Loading…" : tasks.isError ? "Couldn't load the last result." : "Nothing yet. Ask something.";
    return <p className="px-1 text-sm text-muted">{text}</p>;
  }
  return (
    <MainLink route={`/t/${last.id}`} className="flex min-h-0 flex-1 flex-col gap-1.5 rounded-md px-1 py-1 hover:bg-surface-2/60">
      <span className="flex items-center gap-2 text-xs text-muted">
        <StatusGlyph status={last.status} className="size-3.5" />
        <span className="truncate">{last.title}</span>
        <span className="sr-only">{statusLabel[last.status]}</span>
      </span>
      {last.result ? <Markdown source={last.result} className="min-h-0 overflow-y-auto text-sm" /> : null}
    </MainLink>
  );
}
