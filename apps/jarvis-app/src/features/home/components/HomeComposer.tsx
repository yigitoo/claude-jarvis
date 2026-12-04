import { useLocation } from "wouter";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Composer } from "../../composer/components/Composer";
import { ContextLine } from "../../composer/components/ContextLine";
import { openPalette } from "../../palette/paletteStore";
import { useSettings } from "../../settings/store";
import { useCreateTask } from "../../tasks/hooks/useTasks";
import { useWorkspaceSelection } from "../../tasks/hooks/useWorkspaceSelection";

const HOME_DRAFT_KEY = "jarvis.draft.home";

/** The one composer on home, docked in the thumb zone, with its context line above. */
export function HomeComposer() {
  const settings = useSettings();
  const { workspaces, list, selected } = useWorkspaceSelection();
  const create = useCreateTask();
  const [, navigate] = useLocation();

  if (workspaces.isError) return <Notice tone="danger" title="Couldn't load workspaces">{workspaces.error.message}</Notice>;
  if (workspaces.isPending) return <Skeleton className="h-14 rounded-full" />;
  if (!selected) {
    return (
      <Notice title="No workspaces yet">
        Add a project folder on your computer with <code className="font-mono">jarvis workspace add ~/code/my-app</code>. The app can only use folders you allow there.
      </Notice>
    );
  }

  return (
    <section aria-label="New task" className="flex flex-col gap-1">
      <ContextLine workspace={selected} workspaces={list} agent={settings.agent} mode={settings.mode} />
      <Composer
        label={`Message to Jarvis in ${selected.name}`}
        placeholder="Ask Jarvis"
        draftKey={HOME_DRAFT_KEY}
        autoFocus
        withAttachments
        onCommand={openPalette}
        onSubmit={async ({ prompt, source, attachments }, idempotencyKey) => {
          const req = { workspaceId: selected.id, prompt, mode: settings.mode, source, attachments, agent: settings.agent ?? undefined };
          const task = await create.mutateAsync({ req, idempotencyKey });
          navigate(`/t/${task.id}`);
        }}
      />
    </section>
  );
}
