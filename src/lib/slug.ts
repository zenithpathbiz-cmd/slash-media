/** URL slug that keeps Devanagari/Urdu letters and combining marks. */
export function slugify(input: string): string {
  return input.normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 120) || `story-${Date.now()}`;
}
