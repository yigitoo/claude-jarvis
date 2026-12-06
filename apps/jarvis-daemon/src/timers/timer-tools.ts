import { z } from "zod";
import { defineTool, type JarvisTool } from "../mcp/tool-def.js";
import { TIMER_MAX_MS, type TimerService } from "./timer-service.js";

export const TIMER_TOOL_NAMES = { set: "set_timer", list: "list_timers", cancel: "cancel_timer" } as const;

/** Timers and reminders, answered at once: never `sleep` in a shell for them. */
export function timerTools(timers: TimerService): JarvisTool[] {
  return [
    defineTool({
      name: TIMER_TOOL_NAMES.set,
      description:
        "Set a timer or a reminder that fires later on its own: the user's phone and computer say and show the label when it is due. Returns at once, so reply right away. Use this for any 'timer', 'remind me in', 'alarm in N minutes'; never sleep or run a background shell command to wait. Up to 24 hours; for a reminder at a clock time, pass the seconds from now.",
      shape: {
        seconds: z.number().min(1).max(TIMER_MAX_MS / 1000),
        label: z.string().min(1).max(200).describe("What to say when it fires, in the user's language, e.g. 'Çayı ocaktan al'."),
      },
      handler: (a, ctx) => {
        const t = timers.set({ seconds: a.seconds, label: a.label, taskId: ctx.taskId });
        return { text: `Timer ${t.id} set for ${t.dueAt} ("${t.label}").` };
      },
    }),
    defineTool({
      name: TIMER_TOOL_NAMES.list,
      description: "List the timers and reminders that have not fired yet.",
      shape: {},
      handler: () => ({ text: JSON.stringify(timers.list(), null, 2) }),
    }),
    defineTool({
      name: TIMER_TOOL_NAMES.cancel,
      description: "Cancel a timer by its id (from set_timer or list_timers).",
      shape: { id: z.string().min(1) },
      handler: (a) => (timers.cancel(a.id) ? { text: "Cancelled." } : { text: `No timer ${a.id}.`, isError: true }),
    }),
  ];
}
