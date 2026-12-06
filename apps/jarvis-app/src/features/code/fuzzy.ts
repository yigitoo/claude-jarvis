/**
 * Quick-open matching, VS Code style: the query's characters must appear in order. Matches in the
 * file name beat matches in the folders, consecutive runs and word starts score higher, and
 * shorter paths win ties. Returns null when the path does not match.
 */
export function fuzzyScore(path: string, query: string): { score: number; hits: number[] } | null {
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (!q) return { score: 0, hits: [] };
  const p = path.toLowerCase();
  const nameStart = path.lastIndexOf("/") + 1;
  // Prefer matching inside the file name: try from the name first, then from the start.
  const attempt = (from: number) => {
    const hits: number[] = [];
    let i = from;
    for (const ch of q) {
      const at = p.indexOf(ch, i);
      if (at < 0) return null;
      hits.push(at);
      i = at + 1;
    }
    return hits;
  };
  const hits = attempt(nameStart) ?? attempt(0);
  if (!hits) return null;
  let score = 0;
  hits.forEach((h, k) => {
    score += 1;
    if (h >= nameStart) score += 2;
    if (k > 0 && hits[k - 1] === h - 1) score += 3;
    const prev = path[h - 1];
    if (h === nameStart || prev === "/" || prev === "-" || prev === "_" || prev === "." || (prev && prev === prev.toLowerCase() && path[h] !== path[h]!.toLowerCase())) score += 2;
  });
  if (p.slice(nameStart).startsWith(q)) score += 6;
  score -= path.length / 100;
  return { score, hits };
}

export function fuzzyFilter(paths: readonly string[], query: string, limit = 50): Array<{ path: string; hits: number[] }> {
  if (!query.trim()) return paths.slice(0, limit).map((path) => ({ path, hits: [] }));
  const out: Array<{ path: string; hits: number[]; score: number }> = [];
  for (const path of paths) {
    const m = fuzzyScore(path, query);
    if (m) out.push({ path, ...m });
  }
  out.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return out.slice(0, limit).map(({ path, hits }) => ({ path, hits }));
}
