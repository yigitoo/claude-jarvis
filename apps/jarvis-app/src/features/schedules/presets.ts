import type { SchedulePreset } from "./components/ScheduleSheet";

/** Ready-made schedules for an empty list: each opens the sheet filled in, to adjust and save. */
export const SCHEDULE_PRESETS: readonly (SchedulePreset & { when: string })[] = [
  {
    title: "Morning brief",
    when: "Weekdays at 08:30 · Ask",
    prompt: "Morning brief: what changed in this project since yesterday (commits, branches, uncommitted work), anything failing, and the one thing worth doing first today. Keep it short.",
    repeat: "weekdays",
    time: "08:30",
    weekday: 1,
    mode: "ask",
  },
  {
    title: "Run the tests",
    when: "Every day at 09:00 · Build",
    prompt: "Run the project's test suite. If anything fails, find the cause and explain it; don't change code unless the fix is obvious and small.",
    repeat: "daily",
    time: "09:00",
    weekday: 1,
    mode: "build",
  },
  {
    title: "Dependency check",
    when: "Mondays at 10:00 · Ask",
    prompt: "Check this project's dependencies for security advisories and outdated major versions. List what matters, most urgent first. Don't change files.",
    repeat: "weekly",
    time: "10:00",
    weekday: 1,
    mode: "ask",
  },
];
