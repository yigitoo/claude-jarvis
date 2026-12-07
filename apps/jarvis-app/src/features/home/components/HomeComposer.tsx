import { useLocation } from "wouter";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Composer } from "../../composer/components/Composer";
import { ContextLine } from "../../composer/components/ContextLine";
import { openPalette } from "../../palette/paletteStore";
import { useSettings } from "../../settings/store";
import { useCreateTask } from "../../tasks/hooks/useTasks";
import { useWorkspaceSelection } from "../../tasks/hooks/useWorkspaceSelection";

export const HOME_DRAFT_KEY = "jarvis.draft.home";

/** The one composer on home, docked in the thumb zone, with its context line above. */
export function HomeComposer() {
  const settings = useSettings();
  const { workspaces, list, selected } = useWorkspaceSelection();
  const create = useCreateTask();
  const [, navigate] = useLocation();

  if (workspaces.isError) return <Notice tone="danger" title="Couldn't load projects">{workspaces.error.message}</Notice>;
  if (workspaces.isPending) return <Skeleton className="h-14 rounded-xl" />;
  if (!selected) {
    return (
      <Notice title="No projects yet">
        Projects are the folders Jarvis may work in. Allow one when you set Jarvis up on the computer and it shows up here.
      </Notice>
    );
  }

  return (
    <section aria-label="New chat">
      <Composer
        header={<ContextLine workspace={selected} workspaces={list} mode={settings.mode} />}
        label={`Message to Jarvis in ${selected.name}`}
        placeholder="Ask Jarvis"
        draftKey={HOME_DRAFT_KEY}
        autoFocus
        withAttachments
        onCommand={openPalette}
        slash={{ agent: settings.agent, workspaceId: selected.id }}
        onSubmit={async ({ prompt, source, attachments, libraryFileIds }, idempotencyKey) => {
          const req = { workspaceId: selected.id, prompt, mode: settings.mode, source, attachments, libraryFileIds, agent: settings.agent ?? undefined };
          const task = await create.mutateAsync({ req, idempotencyKey });
          navigate(`/t/${task.id}`);
        }}
      />
    </section>
  );
}
