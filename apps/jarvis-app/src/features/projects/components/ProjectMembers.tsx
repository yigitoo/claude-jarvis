import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toast, toastError } from "../../../shared/toast/toast";
import { Switch } from "../../../shared/ui/Switch";
import { useMe } from "../../hub/useHub";

/**
 * Who else works in this project. Sharing lets them start chats in it and read its files; their
 * chats stay theirs. You stay a member (to leave, ask another member to remove you).
 */
export function ProjectMembers({ workspace }: { workspace: Workspace }) {
  const me = useMe();
  const qc = useQueryClient();
  const members = workspace.members ?? [];
  const save = useMutation({
    mutationFn: (next: string[]) => api.setWorkspaceMembers(workspace.id, next),
    onSuccess: (w, next) => {
      qc.setQueryData<Workspace[]>(queryKeys.workspaces, (list) => list?.map((x) => (x.id === w.id ? w : x)));
      const added = next.find((u) => !members.includes(u));
      const name = (id: string) => me.data?.users.find((u) => u.id === id)?.name ?? id;
      toast(added ? `${workspace.name} is shared with ${name(added)}` : `${workspace.name} is no longer shared`, "success");
    },
    onError: (e) => toastError("Couldn't change who's in this project", e),
  });
  const self = me.data?.user.id;
  const others = (me.data?.users ?? []).filter((u) => u.id !== self);
  if (!self || others.length === 0) return null;
  return (
    <section aria-labelledby="project-members">
      <h3 id="project-members" className="mb-1 px-2 text-sm font-medium">Shared with</h3>
      <p className="mb-1 px-2 text-xs leading-relaxed text-muted">They can start chats here and read the project's files. Each person's chats stay their own.</p>
      <div className="divide-y divide-line px-2">
        {others.map((u) => (
          <Switch
            key={u.id}
            label={u.name}
            checked={members.includes(u.id)}
            onChange={(on) => {
              const base = members.length ? members : [self];
              save.mutate(on ? [...new Set([...base, u.id])] : base.filter((m) => m !== u.id));
            }}
          />
        ))}
      </div>
    </section>
  );
}
