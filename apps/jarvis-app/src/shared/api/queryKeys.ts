/** Every TanStack Query key in one place. */
export const queryKeys = {
  health: ["health"] as const,
  workspaces: ["workspaces"] as const,
  tasksAll: ["tasks"] as const,
  tasks: (workspaceId: string | null) => ["tasks", workspaceId] as const,
  taskAll: ["task"] as const,
  task: (id: string) => ["task", id] as const,
  approvals: ["approvals"] as const,
  devices: ["devices"] as const,
  brainSearch: (q: string) => ["brain", "search", q] as const,
  brainPage: (slug: string) => ["brain", "page", slug] as const,
  actions: ["actions"] as const,
  gestures: ["gestures"] as const,
  artifactsAll: ["artifacts"] as const,
  artifacts: (taskId: string | null) => ["artifacts", "list", taskId] as const,
  artifact: (id: string) => ["artifacts", "item", id] as const,
  speechStatus: ["speech", "status"] as const,
};
