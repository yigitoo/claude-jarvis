import { useMemo } from "react";
import type { Task, TaskDetail } from "@superskill/protocol";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Archive, Copy, Ellipsis, Pin, PinOff, Trash2 } from "lucide-react";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast } from "../../../shared/toast/toast";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { chatMarkdown } from "../chatMarkdown";
import { askDeleteTask } from "../deleteStore";
import { useManageTask } from "../hooks/useManageTask";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { usePendingApprovals } from "../../approvals/cache";
import { ApprovalCard } from "../../approvals/components/ApprovalCard";
import { useStickToBottom } from "../hooks/useStickToBottom";
import { buildLog } from "../taskLog";
import { isActive, statusLabel } from "../labels";
import { EarlierTurns } from "./EarlierTurns";
import { useChatRoot } from "../hooks/useChatRoot";
import { FollowUpComposer } from "./FollowUpComposer";
import { PromptBubble } from "./PromptBubble";
import { StatusGlyph } from "./StatusGlyph";
import { TaskOutcome } from "./TaskOutcome";
import { Transcript } from "./Transcript";

const MAX_COPIED_TURNS = 50;

/** The chat's turns, oldest first, from the cache (fetched when not loaded yet). */
async function chatTurns(qc: QueryClient, latest: TaskDetail): Promise<TaskDetail[]> {
  const turns = [latest];
  let parent = latest.task.continueTaskId;
  while (parent && turns.length < MAX_COPIED_TURNS) {
    const id = parent;
    const d = await qc.fetchQuery({ queryKey: queryKeys.task(id), queryFn: () => api.getTask(id), staleTime: 60_000 });
    turns.unshift(d);
    parent = d.task.continueTaskId;
  }
  return turns;
}

/** The open chat's own menu: what the sidebar row offers, plus copying the whole chat. */
function ChatMenu({ detail, root }: { detail: TaskDetail; root: Task }) {
  const qc = useQueryClient();
  const manage = useManageTask();
  const { task } = detail;
  const copy = async () => {
    try {
      const turns = await chatTurns(qc, detail);
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(chatMarkdown(turns));
      toast(turns.length > 1 ? `Copied ${turns.length} turns` : "Chat copied", "info");
    } catch {
      toast("Couldn't copy the chat", "danger");
    }
  };
  /** Archive and delete act on the whole chat: start from its first turn (the daemon takes the rest). */
  const whole = async (run: (root: Task, members: string[]) => void) => {
    const turns = await chatTurns(qc, detail).catch(() => [detail]);
    run(turns[0]!.task, turns.map((t) => t.task.id));
  };
  const items: MenuItem[] = [
    { label: "Copy chat as Markdown", icon: Copy, onSelect: () => void copy() },
    // The pin lives on the chat's first turn, which is what the sidebar reads.
    { label: root.pinned ? "Unpin" : "Pin", icon: root.pinned ? PinOff : Pin, onSelect: () => manage.togglePin(root) },
    { label: "Archive", icon: Archive, onSelect: () => void whole((root, ids) => manage.archive(root, ids)) },
    { label: "Delete", icon: Trash2, tone: "danger", disabled: isActive(task.status), onSelect: () => void whole((root, ids) => askDeleteTask(root, ids)) },
  ];
  return (
    <Menu
      label="Chat options"
      placement="down"
      items={items}
      trigger={<Ellipsis className="size-4.5" strokeWidth={2} aria-hidden="true" />}
      triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8"
    />
  );
}

/** The thread: your request, Jarvis's stream, what needs you, the outcome, then follow-up. */
export function TaskStream({ detail }: { detail: TaskDetail }) {
  const { task, events } = detail;
  // The chat's name is its first turn's title, as in the sidebar; a follow-up keeps its own prompt.
  const root = useChatRoot(task);
  const running = isActive(task.status);
  const approvals = usePendingApprovals(task.id);
  const { ref, onScroll } = useStickToBottom<HTMLDivElement>(events.length + approvals.length);
  const streamedText = useMemo(
    () => buildLog(events).flatMap((i) => (i.kind === "text" ? [i.text] : [])).at(-1) ?? "",
    [events],
  );

  return (
    // One column width for the header and the transcript, so the title lines up with the content.
    <div className="flex h-full min-h-0 flex-col [--page-w:48rem]">
      <ScreenHeader
        title={root.title}
        morphTaskId={task.id}
        icon={
          <span className="hidden size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 sm:inline-flex">
            <StatusGlyph status={task.status} />
          </span>
        }
        actions={<ChatMenu detail={detail} root={root} />}
      />
      <p className="sr-only" role="status">
        Status: {statusLabel[task.status]}
      </p>
      <div ref={ref} onScroll={onScroll} className="fade-edges min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-(--page-w) flex-col gap-6 px-5 pt-4 pb-8 wide:px-8">
          {task.continueTaskId ? <EarlierTurns id={task.continueTaskId} /> : null}
          <PromptBubble task={task} />
          <Transcript events={events} running={running} workspaceId={task.workspaceId} />
          {approvals.map((a) => (
            <ApprovalCard key={a.id} approval={a} />
          ))}
          {!running ? <TaskOutcome task={task} streamedText={streamedText} /> : null}
        </div>
      </div>
      <FollowUpComposer task={task} />
    </div>
  );
}
