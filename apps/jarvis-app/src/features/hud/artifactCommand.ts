import type { Artifact } from "@superskill/protocol";

const NOUN = /\b(artefakt|artifact|artefact)\w*/i;
const SHOW = /\b(aç|göster|getir|ekrana|open|show|bring)\w*/i;
const MAKE = /\b(yap|oluştur|hazırla|çiz|üret|make|create|build|draw|generate)\w*/i;

/**
 * "son artefaktı aç", "show the artifact" -> show; "bir artefakt yap…" -> make (it still runs as
 * a task, on the full HUD so the new one lands on its stage). Anything else -> null.
 */
export function artifactCommand(text: string): "show" | "make" | null {
  const t = text.trim();
  if (!NOUN.test(t)) return null;
  if (MAKE.test(t)) return "make";
  if (SHOW.test(t) || t.split(/\s+/).length <= 3) return "show";
  return null;
}

const words = (s: string) => s.toLocaleLowerCase("tr").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

/** The artifact the sentence names by its title's words, else the newest one. */
export function pickArtifact(list: readonly Artifact[], text: string): Artifact | null {
  if (list.length === 0) return null;
  const said = new Set(words(text));
  let best: { a: Artifact; score: number } | null = null;
  for (const a of list) {
    const score = words(a.title).filter((w) => said.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { a, score };
  }
  return best?.a ?? list.reduce((n, a) => (a.updatedAt > n.updatedAt ? a : n));
}
