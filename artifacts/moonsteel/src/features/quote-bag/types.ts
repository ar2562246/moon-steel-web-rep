import type { SpecSection } from "@/features/quote-bag/spec";

/** One product in the visitor's quote bag. Kept in the browser only until the request is sent. */
export type QuoteBagItem = {
  id: string;
  catalogSlug: string;
  name: string;
  image?: string;
  /** Product page, for "Edit". */
  path: string;
  /** Configurator product in the quote service; absent for products added as listed. */
  quoteSlug?: string;
  /** Configurator values exactly as the quote service returned them. */
  values?: Record<string, unknown>;
  /** Short lines shown in the bag, e.g. "Length: 1500 mm" (millimetres; used when `spec` is absent). */
  summary: string[];
  /** The full configuration, shown in the visitor's unit. */
  spec?: SpecSection[];
  /** Visitor's note for products added as listed. */
  details?: string;
  quantity: number;
};

export const MAX_BAG_ITEMS = 20;
export const STORAGE_KEY = "ms-quote-bag-v1";

/** Clean what was read from storage: drop anything malformed. */
export function parseStoredBag(raw: string | null): QuoteBagItem[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (x): x is QuoteBagItem =>
          !!x &&
          typeof x === "object" &&
          typeof (x as QuoteBagItem).id === "string" &&
          typeof (x as QuoteBagItem).catalogSlug === "string" &&
          typeof (x as QuoteBagItem).name === "string" &&
          Array.isArray((x as QuoteBagItem).summary)
      )
      .map((x) => ({ ...x, spec: Array.isArray(x.spec) ? x.spec : undefined, quantity: Math.min(1000, Math.max(1, Math.floor(Number(x.quantity) || 1))) }))
      .slice(0, MAX_BAG_ITEMS);
  } catch {
    return [];
  }
}
