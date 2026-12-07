import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateVaultSecretRequest, DbQueryRequest, PatchDbConnectionRequest, PatchVaultSecretRequest, SaveDbConnectionRequest } from "@superskill/protocol";
import { api } from "../../shared/api";
import type { DbRowsRef } from "../../shared/api/databases";
import { queryKeys } from "../../shared/api/queryKeys";
import { toast, toastError } from "../../shared/toast/toast";

export const useDbConnections = () => useQuery({ queryKey: queryKeys.dbConnections, queryFn: () => api.dbConnections() });

export const useDbDatabases = (id: string | null) =>
  useQuery({ queryKey: queryKeys.dbDatabases(id ?? ""), queryFn: () => api.dbDatabases(id!), enabled: !!id, staleTime: 60_000, retry: false });

export const useDbObjects = (id: string | null, database: string | null) =>
  useQuery({ queryKey: queryKeys.dbObjects(id ?? "", database), queryFn: () => api.dbObjects(id!, database ?? undefined), enabled: !!id, staleTime: 60_000, retry: false });

export const useDbColumns = (id: string | null, database: string | null, schema: string | null, object: string | null) =>
  useQuery({
    queryKey: queryKeys.dbColumns(id ?? "", database, schema, object ?? ""),
    queryFn: () => api.dbColumns(id!, { database: database ?? undefined, schema: schema ?? undefined, object: object! }),
    enabled: !!id && !!object,
    staleTime: 60_000,
    retry: false,
  });

/** One page of a table or collection; the previous page stays on screen while the next loads. */
export const useDbRows = (id: string | null, ref: DbRowsRef | null) =>
  useQuery({
    queryKey: queryKeys.dbRows(id ?? "", ref),
    queryFn: ({ signal }) => api.dbRows(id!, ref!, signal),
    enabled: !!id && !!ref,
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useDbHistory = (id: string | null) => useQuery({ queryKey: queryKeys.dbHistory(id ?? ""), queryFn: () => api.dbHistory(id!), enabled: !!id });

/** Connections written in the user's projects (scanned on the hub). */
export const useDiscoveredDbConnections = (enabled = true) => useQuery({ queryKey: queryKeys.dbDiscovered, queryFn: () => api.discoveredDbConnections(), enabled, staleTime: 60_000 });

export function useImportDbConnections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.importDbConnections(ids),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: queryKeys.dbAll });
      void qc.invalidateQueries({ queryKey: queryKeys.vault });
      if (r.imported.length) toast(`Added ${r.imported.length} connection${r.imported.length === 1 ? "" : "s"}`, "success");
      if (r.failed.length) toast(`${r.failed.length} couldn't be added: ${r.failed[0]!.error}`, "danger");
    },
    onError: (e) => toastError("Couldn't add the connections", e),
  });
}

export function useDbConnectionMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.dbAll });
    void qc.invalidateQueries({ queryKey: queryKeys.vault });
  };
  return {
    create: useMutation({ mutationFn: (req: SaveDbConnectionRequest) => api.createDbConnection(req), onSuccess: refresh, onError: (e) => toastError("Couldn't save the connection", e) }),
    update: useMutation({ mutationFn: ({ id, patch }: { id: string; patch: PatchDbConnectionRequest }) => api.patchDbConnection(id, patch), onSuccess: refresh, onError: (e) => toastError("Couldn't save the connection", e) }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteDbConnection(id),
      onSuccess: () => {
        refresh();
        toast("Connection deleted", "neutral");
      },
      onError: (e) => toastError("Couldn't delete the connection", e),
    }),
  };
}

export const useTestDraft = () => useMutation({ mutationFn: (req: SaveDbConnectionRequest) => api.testDbDraft(req) });
export const useTestConnection = () => useMutation({ mutationFn: (id: string) => api.testDbConnection(id) });

export function useRunQuery(id: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ req, signal }: { req: DbQueryRequest; signal?: AbortSignal }) => api.dbQuery(id!, req, signal),
    onSettled: () => {
      if (id) void qc.invalidateQueries({ queryKey: queryKeys.dbHistory(id) });
    },
    onSuccess: (r) => {
      // A write may have changed what the browser shows.
      if (r.kind === "result" && r.write && id) void qc.invalidateQueries({ queryKey: ["databases", id] });
    },
  });
}

export function useClearHistory(id: string | null) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api.clearDbHistory(id!), onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.dbHistory(id ?? "") }) });
}

// ---------- vault ----------

export const useVaultSecrets = () => useQuery({ queryKey: queryKeys.vault, queryFn: () => api.vaultSecrets() });

export function useVaultMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.vault });
    void qc.invalidateQueries({ queryKey: queryKeys.dbConnections });
  };
  return {
    create: useMutation({ mutationFn: (req: CreateVaultSecretRequest) => api.createVaultSecret(req), onSuccess: refresh, onError: (e) => toastError("Couldn't save the secret", e) }),
    update: useMutation({ mutationFn: ({ id, patch }: { id: string; patch: PatchVaultSecretRequest }) => api.patchVaultSecret(id, patch), onSuccess: refresh, onError: (e) => toastError("Couldn't save the secret", e) }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteVaultSecret(id), onSuccess: refresh, onError: (e) => toastError("Couldn't delete the secret", e) }),
  };
}

/** The current authenticator code, refreshed when it rolls over. */
export const useVaultTotp = (id: string | null) =>
  useQuery({
    queryKey: [...queryKeys.vault, "totp", id],
    queryFn: ({ signal }) => api.vaultTotp(id!, signal),
    enabled: !!id,
    gcTime: 0,
    refetchInterval: (q) => Math.max(1, q.state.data?.expiresIn ?? 30) * 1000,
  });
