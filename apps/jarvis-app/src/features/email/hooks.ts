import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ConfigureEmailRequest, EmailAccount, EmailDraft, EmailStatus, EmailTemplate, OutboxItem, SaveEmailTemplateRequest } from "@superskill/protocol";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast } from "../../shared/toast/toast";

const OUTBOX_REFRESH_MS = 30_000;

export const useEmailStatus = () => useQuery({ queryKey: queryKeys.emailStatus, queryFn: () => api.emailStatus(), staleTime: 60_000 });
export const useOutbox = () => useQuery({ queryKey: queryKeys.emailOutbox, queryFn: () => api.emailOutbox(), refetchInterval: OUTBOX_REFRESH_MS });
export const useEmailTemplates = () => useQuery({ queryKey: queryKeys.emailTemplates, queryFn: () => api.emailTemplates(), staleTime: 60_000 });

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" });

export function useEmailAccount() {
  const qc = useQueryClient();
  const set = (s: EmailStatus) => qc.setQueryData(queryKeys.emailStatus, s);
  const connect = useMutation({
    mutationFn: (body: ConfigureEmailRequest) => api.configureEmail(body),
    onSuccess: (s, body) => {
      set(s);
      toast("Account added", "success", { description: `Jarvis can send as ${body.address}. Each email a task writes asks you first.` });
    },
  });
  const remove = useMutation({
    mutationFn: (a: EmailAccount) => api.removeEmailAccount(a.id),
    onSuccess: (s, a) => {
      set(s);
      toast(`Removed ${a.address}`, "neutral", { description: "Its password was deleted from this computer." });
    },
    onError: (e) => toast("Couldn't remove it", "danger", { description: e.message }),
  });
  const makeDefault = useMutation({
    mutationFn: (a: EmailAccount) => api.setDefaultEmailAccount(a.id),
    onSuccess: (s, a) => {
      set(s);
      toast(`Sending from ${a.address} by default`);
    },
    onError: (e) => toast("Couldn't change it", "danger", { description: e.message }),
  });
  return { connect, remove, makeDefault };
}

export function useSendEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (draft: EmailDraft) => api.sendEmail(draft),
    onSuccess: (m: OutboxItem) => {
      void qc.invalidateQueries({ queryKey: queryKeys.emailOutbox });
      if (m.status === "failed") toast("Not sent", "danger", { description: m.error ?? undefined });
      else if (m.status === "scheduled") toast("Scheduled", "success", { description: `Goes out ${when(m.sendAt)}.` });
      else toast("Sent", "success", { description: `To ${m.to.join(", ")}` });
    },
    onError: (e) => toast("Couldn't send", "danger", { description: e.message }),
  });
}

export function useCancelEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.cancelEmail(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.emailOutbox });
      toast("Scheduled email cancelled");
    },
    onError: (e) => toast("Couldn't cancel", "danger", { description: e.message }),
  });
}

export function useRetryEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.retryEmail(id),
    onSuccess: (m) => {
      void qc.invalidateQueries({ queryKey: queryKeys.emailOutbox });
      if (m.status === "failed") toast("It failed again", "danger", { description: m.error ?? undefined });
      else toast(m.status === "sent" ? "Email sent" : "Sending the email");
    },
    onError: (e) => toast("Couldn't send it again", "danger", { description: e.message }),
  });
}

export function useTemplateMutations() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.emailTemplates });
  const save = useMutation({
    mutationFn: ({ id, body }: { id?: string; body: SaveEmailTemplateRequest }) => (id ? api.updateEmailTemplate(id, body) : api.createEmailTemplate(body)),
    onSuccess: (t: EmailTemplate, v) => {
      void refresh();
      toast(v.id ? `Saved "${t.name}"` : `Template "${t.name}" added`, "success");
    },
    onError: (e) => toast("Couldn't save the template", "danger", { description: e.message }),
  });
  const remove = useMutation({
    mutationFn: (t: EmailTemplate) => api.deleteEmailTemplate(t.id),
    onSuccess: (_r, t) => {
      void refresh();
      toast(`Deleted "${t.name}"`);
    },
    onError: (e) => toast("Couldn't delete it", "danger", { description: e.message }),
  });
  return { save, remove };
}

export { when as sendTimeText };
