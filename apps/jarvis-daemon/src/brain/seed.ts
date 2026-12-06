import type { BrainStore } from "./brain-store.js";

/** The "You" part of memory starts with the name Jarvis was set up with; agents fill in the rest. */
export function seedProfile(brain: BrainStore, name: string | null): void {
  if (!name || brain.exists("me/profile")) return;
  try {
    brain.put("me/profile", { title: "Profile", type: "profile", body: `# Profile\n\nWho the user is. Jarvis and its agents keep this up to date.\n\n- Name: ${name}` });
  } catch {
    // A read-only or missing brain folder must not stop the daemon.
  }
}
