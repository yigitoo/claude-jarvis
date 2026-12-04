import { readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ConfigStore } from "../config/config.js";

/** Splits a persona file into the base persona and the voice-mode addendum. */
export const VOICE_MARKER = "<!-- voice -->";
/** The user's own persona, next to config.json (~/.jarvis/persona.md). */
export const PERSONA_FILE = "persona.md";

/** Used only if the built-in file is missing from an unusual install. */
const FALLBACK_PERSONA = `You are Jarvis, the user's calm, precise assistant on their own computer. {{address}} Reply in the user's language. Never claim an action you did not take; risky actions go through the approval flow.\n\n${VOICE_MARKER}\n\nVoice mode: answer in one to three short spoken sentences, no markdown, never read code or paths aloud, and offer to put details on screen.`;

export type PersonaSource = "config" | "home" | "builtin";

export interface PersonaTemplate {
  base: string;
  voice: string;
  source: PersonaSource;
  path: string | null;
}

/** The built-in jarvis.md: next to this module under src/, or ../src/persona/ from a dist/ chunk. */
export function builtinPersonaPaths(): string[] {
  return [fileURLToPath(new URL("./jarvis.md", import.meta.url)), fileURLToPath(new URL("../src/persona/jarvis.md", import.meta.url))];
}

function readText(path: string): string | null {
  try {
    const text = readFileSync(path, "utf8").trim();
    return text || null;
  } catch {
    return null;
  }
}

function split(text: string): { base: string; voice: string | null } {
  const at = text.indexOf(VOICE_MARKER);
  if (at < 0) return { base: text.trim(), voice: null };
  return { base: text.slice(0, at).trim(), voice: text.slice(at + VOICE_MARKER.length).trim() || null };
}

export interface PersonaLookup {
  /** persona.path from config (relative paths are taken from the Jarvis home). */
  configPath: string | null;
  /** The Jarvis home (~/.jarvis or $JARVIS_HOME). */
  home: string;
  builtinPaths?: readonly string[];
}

/**
 * Persona text, first found: persona.path from config, then <home>/persona.md, then the
 * built-in jarvis.md. A user file without the voice marker keeps the built-in voice addendum.
 * Read on every call, so edits apply to the next task without a restart.
 */
export function loadPersona(o: PersonaLookup): PersonaTemplate {
  let builtin: { text: string; path: string | null } = { text: FALLBACK_PERSONA, path: null };
  for (const p of o.builtinPaths ?? builtinPersonaPaths()) {
    const text = readText(p);
    if (text) {
      builtin = { text, path: p };
      break;
    }
  }
  const builtinParts = split(builtin.text);
  const builtinVoice = builtinParts.voice ?? "";
  const candidates: Array<[PersonaSource, string | null]> = [
    ["config", o.configPath ? (isAbsolute(o.configPath) ? o.configPath : resolve(o.home, o.configPath)) : null],
    ["home", join(o.home, PERSONA_FILE)],
  ];
  for (const [source, path] of candidates) {
    const text = path ? readText(path) : null;
    if (!text || !path) continue;
    const parts = split(text);
    return { base: parts.base, voice: parts.voice ?? builtinVoice, source, path };
  }
  return { base: builtinParts.base, voice: builtinVoice, source: "builtin", path: builtin.path };
}

/** Keeps a configured name to one plain line (it is pasted into a system prompt). */
function cleanName(name: string | null | undefined): string | null {
  const n = (name ?? "").replace(/[\u0000-\u001f\u007f{}<>`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 64);
  return n || null;
}

/** How Jarvis addresses the user: by name when known; otherwise "sir", in English only. */
export function addressLine(userName: string | null | undefined): string {
  const name = cleanName(userName);
  if (name) return `The user's name is ${name}. Address them as ${name}, now and then rather than in every sentence, in every language.`;
  return `You do not know the user's name. In English, address them as "sir"; in other languages use no title, just the polite form of address.`;
}

export interface RenderOptions {
  userName: string | null | undefined;
  /** The task was spoken (CreateTaskRequest.source "voice"): add the voice-mode addendum. */
  voice: boolean;
}

/** Fills {{address}} and {{name}} and appends the voice addendum for spoken requests. */
export function renderPersona(t: Pick<PersonaTemplate, "base" | "voice">, o: RenderOptions): string {
  const name = cleanName(o.userName);
  const fill = (s: string): string => s.replaceAll("{{address}}", addressLine(name)).replaceAll("{{name}}", name ?? "sir");
  const parts = [fill(t.base), ...(o.voice && t.voice ? [fill(t.voice)] : [])];
  return parts.join("\n\n");
}

/** Persona for a task, from the live config (empty string when persona.enabled is false). */
export function personaProvider(config: ConfigStore): (voice: boolean) => string {
  return (voice) => {
    const cfg = config.get();
    if (!cfg.persona.enabled) return "";
    return renderPersona(loadPersona({ configPath: cfg.persona.path, home: config.paths.home }), { userName: cfg.user.name, voice });
  };
}
