/**
 * Products without a configurator ("as listed"): their website description stands in for the
 * configuration, in the quote list and on the estimate line staff price.
 */

/** Link2Tax keeps at most this much text for a plain line's details. */
export const PLAIN_DETAILS_MAX = 1000;

/** The "Specifications" bullets of a catalog description, else its first paragraph. */
export function catalogSpecLines(details: string): string[] {
  const lines = details.split(/\r?\n/).map((l) => l.trim());
  const bullets = lines.filter((l) => /^[•\-*]\s*/.test(l)).map((l) => l.replace(/^[•\-*]\s*/, "")).filter(Boolean);
  if (bullets.length) return bullets;
  const first = details.split(/\n\s*\n/)[0]?.replace(/\s+/g, " ").trim();
  return first ? [first] : [];
}

/** The estimate line's details: the website description, then the visitor's notes (kept whole). */
export function plainDetails(description: string | null | undefined, notes: string | null | undefined): string | undefined {
  const note = notes?.trim() ? `Customer notes: ${notes.trim()}` : "";
  const room = PLAIN_DETAILS_MAX - (note ? note.length + 2 : 0);
  let desc = (description ?? "").trim();
  if (desc.length > room) desc = room > 1 ? `${desc.slice(0, room - 1).trimEnd()}…` : "";
  const text = [desc, note].filter(Boolean).join("\n\n").slice(0, PLAIN_DETAILS_MAX);
  return text || undefined;
}
