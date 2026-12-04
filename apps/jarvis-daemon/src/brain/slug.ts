/** Brain slugs: lowercase path segments, e.g. "projects/acme/decisions/2026-12-04-auth". */
const SEGMENT = "[a-z0-9][a-z0-9._-]*";
const SLUG_RE = new RegExp(`^${SEGMENT}(/${SEGMENT})*$`);
export const SLUG_MAX_LENGTH = 200;

export class InvalidSlugError extends Error {
  override name = "InvalidSlugError";
}

export function normalizeSlug(input: string): string {
  const slug = input.trim().toLowerCase().replace(/\.md$/, "").replace(/^\/+|\/+$/g, "");
  if (slug.length === 0 || slug.length > SLUG_MAX_LENGTH || !SLUG_RE.test(slug) || slug.split("/").some((s) => s === "." || s === "..")) {
    throw new InvalidSlugError(`Invalid brain slug "${input}" (use lowercase a-z0-9._- segments separated by /)`);
  }
  return slug;
}

export function isValidSlug(input: string): boolean {
  try {
    normalizeSlug(input);
    return true;
  } catch {
    return false;
  }
}
