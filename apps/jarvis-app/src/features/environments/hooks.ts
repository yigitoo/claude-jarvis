import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AddServerRequest, Workspace } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast } from "../../shared/toast/toast";
import { updateSettings } from "../settings/store";

const REPOS_STALE_MS = 5 * 60_000;

export const useGithubRepos = (enabled = true) => useQuery({ queryKey: queryKeys.githubRepos, queryFn: () => api.githubRepos(), staleTime: REPOS_STALE_MS, enabled });

export const useSshHosts = (enabled = true) => useQuery({ queryKey: queryKeys.sshHosts, queryFn: () => api.sshHosts(), staleTime: REPOS_STALE_MS, enabled });

/** Clone, add a server, remove: each refreshes the project list; the first two also select the new project. */
export function useEnvironmentMutations() {
  const qc = useQueryClient();
  const added = (w: Workspace) => {
    qc.setQueryData<Workspace[]>(queryKeys.workspaces, (list) => (list?.some((x) => x.id === w.id) ? list : [...(list ?? []), w]));
    void qc.invalidateQueries({ queryKey: queryKeys.workspaces });
    void qc.invalidateQueries({ queryKey: queryKeys.githubRepos });
    updateSettings({ workspaceId: w.id });
  };
  const clone = useMutation({
    mutationFn: (repo: string) => api.cloneGithubRepo(repo),
    onSuccess: (w, repo) => {
      added(w);
      toast(`${repo} is ready`, "success", { description: "New tasks run in it on this computer." });
    },
    onError: (e, repo) => toast(`Couldn't clone ${repo}`, "danger", { description: e.message }),
  });
  const addServer = useMutation({
    mutationFn: (body: AddServerRequest) => api.addServer(body),
    onSuccess: (w) => {
      added(w);
      toast(`Added ${w.name}`, "success", { description: `New tasks run on ${w.host}.` });
    },
    onError: (e) => toast("Couldn't add the server", "danger", { description: e.message }),
  });
  const remove = useMutation({
    mutationFn: (w: Workspace) => api.removeWorkspace(w.id),
    onSuccess: (_r, w) => {
      qc.setQueryData<Workspace[]>(queryKeys.workspaces, (list) => list?.filter((x) => x.id !== w.id));
      void qc.invalidateQueries({ queryKey: queryKeys.workspaces });
      void qc.invalidateQueries({ queryKey: queryKeys.githubRepos });
      toast(`Removed ${w.name}`, "neutral", { description: w.host ? "Nothing on the server was touched." : "The clone stays in ~/.jarvis/repos." });
    },
    onError: (e) => toast("Couldn't remove it", "danger", { description: e.message }),
  });
  return { clone, addServer, remove };
}
