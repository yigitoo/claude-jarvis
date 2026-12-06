import type { BrainPage } from "@superskill/protocol";

export type MemoryGroupId = "you" | "projects" | "people" | "topics";

export const MEMORY_GROUPS: readonly { id: MemoryGroupId; title: string; hint: string }[] = [
  { id: "you", title: "You", hint: "Who you are and how you want Jarvis to work." },
  { id: "projects", title: "Projects", hint: "What Jarvis knows about each project." },
  { id: "people", title: "People", hint: "People you've mentioned." },
  { id: "topics", title: "Topics", hint: "Subjects that keep coming up." },
];

export function memoryGroupOf(slug: string): MemoryGroupId {
  if (slug.startsWith("me/")) return "you";
  if (slug.startsWith("projects/")) return "projects";
  if (slug.startsWith("people/")) return "people";
  return "topics";
}

/** Pages by section, each newest first; "You" puts the profile, then preferences, first. */
export function memoryGroups(pages: readonly BrainPage[]): Record<MemoryGroupId, BrainPage[]> {
  const out: Record<MemoryGroupId, BrainPage[]> = { you: [], projects: [], people: [], topics: [] };
  for (const p of pages) out[memoryGroupOf(p.slug)].push(p);
  const order = ["me/profile", "me/preferences"];
  const rank = (s: string) => (order.includes(s) ? order.indexOf(s) : order.length);
  for (const list of Object.values(out)) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  out.you.sort((a, b) => rank(a.slug) - rank(b.slug));
  return out;
}

/** What the agent is asked when you tell Jarvis what to remember, change or forget. */
export function memoryEditPrompt(said: string): string {
  return [
    `Update my memory (the Jarvis brain), nothing else: ${said.trim()}`,
    "",
    "brain_get the right page first, then brain_put it back: me/profile (who I am), me/preferences (how I want you to work), people/<name>, projects/<project> or topics/<subject>. One fact per line; replace what changed. To forget something, take it out of its page. Reply in one short sentence saying what you changed.",
  ].join("\n");
}
