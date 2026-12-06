import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateScheduleRequest, PatchScheduleRequest, Schedule } from "@superskill/protocol";
import { useLocation } from "wouter";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { toastError } from "../../../shared/toast/toast";
import { upsertTask } from "../../tasks/cache";

export const useSchedules = () => useQuery({ queryKey: queryKeys.schedules, queryFn: () => api.listSchedules(), refetchInterval: 60_000 });

const fail = (what: string) => (e: unknown) => toastError(`Couldn't ${what}`, e);

export function useScheduleMutations() {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const refresh = () => void qc.invalidateQueries({ queryKey: queryKeys.schedules });
  const put = (s: Schedule) => qc.setQueryData<Schedule[]>(queryKeys.schedules, (list) => (list ? list.map((x) => (x.id === s.id ? s : x)) : list));

  return {
    create: useMutation({ mutationFn: (req: CreateScheduleRequest) => api.createSchedule(req), onSuccess: refresh, onError: fail("save the schedule") }),
    patch: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: PatchScheduleRequest }) => api.patchSchedule(id, patch),
      onSuccess: (s) => {
        put(s);
        refresh();
      },
      onError: fail("change the schedule"),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.deleteSchedule(id),
      onSuccess: (_r, id) => qc.setQueryData<Schedule[]>(queryKeys.schedules, (list) => list?.filter((x) => x.id !== id)),
      onError: fail("delete the schedule"),
    }),
    run: useMutation({
      mutationFn: (id: string) => api.runSchedule(id),
      onSuccess: (task) => {
        upsertTask(qc, task);
        refresh();
        navigate(`/t/${task.id}`);
      },
      onError: fail("start it"),
    }),
  };
}
