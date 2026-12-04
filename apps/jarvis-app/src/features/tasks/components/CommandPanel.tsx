import { useLocation } from "wouter";
import { useSettings, updateSettings } from "../../settings/store";
import { Composer } from "../../composer/components/Composer";
import { ModePicker } from "../../composer/components/ModePicker";
import { AgentPicker } from "../../composer/components/AgentPicker";
import { AgentApprovalNote } from "../../composer/components/AgentApprovalNote";
import { WorkspacePicker } from "../../composer/components/WorkspacePicker";
import { LookButton } from "../../vision/components/LookButton";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Notice } from "../../../shared/ui/Notice";
import { useCreateTask } from "../hooks/useTasks";
import { useWorkspaceSelection } from "../hooks/useWorkspaceSelection";
import { modeHint } from "../labels";

const HOME_DRAFT_KEY = "jarvis.draft.home";

/** Workspace + the big composer. The one primary thing on the home screen. */
export function CommandPanel() {
  const settings = useSettings();
  const { workspaces, list, selected, select } = useWorkspaceSelection();
  const create = useCreateTask();
  const [, navigate] = useLocation();

  if (workspaces.isError) {
    return <Notice tone="danger" title="Couldn't load workspaces">{workspaces.error.message}</Notice>;
  }
  if (workspaces.isPending) return <Skeleton className="h-36 rounded-lg" />;
  if (!selected) {
    return (
      <Notice title="No workspaces yet">
        Add a project folder on your computer with <code className="font-mono">jarvis workspace add ~/code/my-app</code>. The app can only use folders you allow there.
      </Notice>
    );
  }

  return (
    <section aria-label="New task" className="flex flex-col gap-2">
      <div className="flex h-8 items-center justify-between">
        <WorkspacePicker workspaces={list} value={selected.id} onChange={select} />
        <AgentPicker value={settings.agent} onChange={(agent) => updateSettings({ agent })} />
      </div>
      <Composer
        label={`Message to Jarvis in ${selected.name}`}
        placeholder="Ask, plan, or build something…"
        draftKey={HOME_DRAFT_KEY}
        autoFocus
        withAttachments
        toolbar={
          <>
            <ModePicker value={settings.mode} onChange={(mode) => updateSettings({ mode })} />
            <LookButton />
          </>
        }
        onSubmit={async ({ prompt, source, attachments }, idempotencyKey) => {
          const req = { workspaceId: selected.id, prompt, mode: settings.mode, source, attachments, agent: settings.agent ?? undefined };
          const task = await create.mutateAsync({ req, idempotencyKey });
          navigate(`/t/${task.id}`);
        }}
      />
      <p className="px-0.5 text-sm text-muted">{modeHint[settings.mode]}</p>
      <AgentApprovalNote agent={settings.agent} />
    </section>
  );
}
