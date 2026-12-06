import { Github, Laptop, Server, type LucideIcon } from "lucide-react";
import type { Workspace } from "@superskill/protocol";

/** Where a project's tasks run: a folder here, a GitHub clone here, or a folder on a server. */
export type Where = "local" | "github" | "vps";

export const whereOf = (w: Pick<Workspace, "host" | "repo"> | null | undefined): Where => (w?.host ? "vps" : w?.repo ? "github" : "local");

export const whereIcon: Record<Where, LucideIcon> = { local: Laptop, github: Github, vps: Server };

/** Short chip text: "Local", "GitHub", or the server's name. */
export const whereLabel = (w: Workspace): string => (w.host ? w.host.replace(/^[^@]*@/, "") : w.repo ? "GitHub" : "Local");

/** Second line in pickers: where the folder actually is. */
export const locationHint = (w: Workspace): string => (w.host ? `${w.host}:${w.path}` : w.repo ? w.repo : w.path.replace(/^\/Users\/[^/]+/, "~"));
