import type { QueryKey } from "@tanstack/react-query";
import { LIBRARY_CHANGED_ID, type JarvisEvent } from "@superskill/protocol";
import { queryKeys } from "../../shared/api/queryKeys";
import type { EventHandler } from "./types";

type Changed = Extract<JarvisEvent, { type: "changed" }>;

/** The cached queries a `changed` event makes stale, by resource. The hub only sends us our own. */
export function keysFor(e: Changed): QueryKey[] {
  switch (e.resource) {
    case "tasks":
      return [queryKeys.tasksAll, queryKeys.taskAll, queryKeys.tasksArchived];
    case "todos":
      return [e.id ? queryKeys.todos(e.id) : ["issues"]];
    case "schedules":
      return [queryKeys.schedules];
    case "artifacts":
      // The Library rides on this resource (old apps accept it): its id says which list.
      if (e.id === LIBRARY_CHANGED_ID) return [queryKeys.library];
      return e.id === null ? [queryKeys.artifactsAll, queryKeys.library] : [queryKeys.artifactsAll];
    case "brain":
      return [["brain"]];
    case "workspaces":
      return [queryKeys.workspaces];
    case "email":
      return [["email"]];
    case "devices":
      // Also sent when someone changes their profile picture: the faces refresh.
      return [queryKeys.devices, queryKeys.me];
    case "hub":
      return [queryKeys.hubAll];
    case "databases":
      // A connection added or changed, or a query ran (history): the list and that connection.
      return e.id ? [queryKeys.dbConnections, queryKeys.dbHistory(e.id)] : [queryKeys.dbAll];
    case "vault":
      return [queryKeys.vault, queryKeys.dbConnections];
    default:
      // A resource this screen set doesn't cache (or a newer hub's): nothing to refetch here.
      return [];
  }
}

/**
 * Something changed on the hub, maybe from another device (a task started on the phone, a project
 * shared by the other user): refetch what shows it. The event only names the resource and id;
 * the data comes from the usual API calls, so it is checked against the user like any read.
 */
export const changedEventHandler: EventHandler = (event, { qc }) => {
  if (event.type !== "changed") return;
  for (const queryKey of keysFor(event)) void qc.invalidateQueries({ queryKey });
};
