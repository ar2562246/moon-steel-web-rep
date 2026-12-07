import type { SupabaseClient } from "@supabase/supabase-js";

/** A catalog product's configurator in the quote service (Link2Tax, Company > Website), and how it starts. */
export type QuoteLink = { quote: string; preset?: Record<string, unknown> };

/**
 * Default links, used when a product has no link saved in the admin (Catalog > product > Quote configurator).
 * `preset` is applied to the configurator's defaults when the form opens, so each catalog variant starts as
 * what its page shows (for example no undershelf). Products not listed here are added to the quote as listed.
 */
export const QUOTE_PRODUCTS: Record<string, QuoteLink> = {
  "stainless-steel-work-table": { quote: "work-table" },
  "work-table-without-under-shelf": { quote: "work-table", preset: { under_shelf_enabled: false, over_shelf_enabled: false } },
  "work-table-with-1-under-shelf": { quote: "work-table", preset: { under_shelf_enabled: true, under_shelf_qty: 1, over_shelf_enabled: false } },
  "work-table-with-2-under-shelves": { quote: "work-table", preset: { under_shelf_enabled: true, under_shelf_qty: 2, over_shelf_enabled: false } },
  "work-table-with-1-under-shelf-and-1-over-shelf": { quote: "work-table", preset: { under_shelf_enabled: true, under_shelf_qty: 1, over_shelf_enabled: true, over_shelf_qty: 1 } },
  "work-table-with-2-under-shelf-and-2-over-shelf": { quote: "work-table", preset: { under_shelf_enabled: true, under_shelf_qty: 2, over_shelf_enabled: true, over_shelf_qty: 2 } },
  "counter-with-sliding-doors": { quote: "work-counter", preset: { doors_enabled: true, door_kind: "sliding", over_shelf_enabled: false } },
  "counter-with-flap-doors": { quote: "work-counter", preset: { doors_enabled: true, door_kind: "flap", over_shelf_enabled: false } },
  "wall-cabinet-with-sliding-doors": { quote: "wall-cabinet", preset: { doors_enabled: true, door_kind: "sliding" } },
  "wall-cabinet-with-flap-doors": { quote: "wall-cabinet", preset: { doors_enabled: true, door_kind: "flap" } },
  "hand-wash-sink": { quote: "hand-wash-sink" },
  // 24″ × 24″ × 24″ janitorial sink: a sink table with one bowl, no shelves.
  "mop-sink": { quote: "sink-table", preset: { length: 610, width: 610, height: 610, under_shelf_enabled: false, over_shelf_enabled: false, sinks: [{ length: 500, width: 500, height: 300 }] } },
  "wall-shelf": { quote: "wall-shelf" },
  // 25″ dia × 32″ high with a hinged half-open lid.
  "stainless-steel-cylindrical-container-25-dia-x-32-height-with-half-open-lid-heavy-duty-hinges": { quote: "waste-bin", preset: { diameter: 635, height: 813, lid_enabled: true, wheel_hardware: "none" } },
  "racks-for-storage": { quote: "storage-rack" },
  "single-tray-trolley": { quote: "tray-trolley", preset: { frame_kind: "single" } },
  "double-tray-trolley": { quote: "tray-trolley", preset: { frame_kind: "double" } },
  // Drains: one configurator; interlocking strips vs a sheet top.
  "ss-304-interlocking-box-drain-grating-with-drainage-channel": {
    quote: "floor-grating",
    preset: { top_kind: "strip", height: 25, grid_size: 25, top_thickness: 1.5, bottom_kind: "drain_tray", drain_tray_thickness: 1.5 },
  },
  "drain-channel": { quote: "floor-grating", preset: { top_kind: "sheet", bottom_kind: "drain_tray" } },
  "floor-grating-drain-channel": { quote: "floor-grating", preset: { top_kind: "sheet", top_thickness: 6, bottom_kind: "drain_tray", drain_tray_thickness: 1.5 } },
  "exhaust-hood-wall-mounted": { quote: "exhaust-hood", preset: { mount: "wall" } },
  "exhaust-hood-island-type": { quote: "exhaust-hood", preset: { mount: "island" } },
};

function defaultLink(catalogSlug: string): QuoteLink | null {
  return Object.prototype.hasOwnProperty.call(QUOTE_PRODUCTS, catalogSlug) ? QUOTE_PRODUCTS[catalogSlug]! : null;
}

export function quoteSlugForCatalogSlug(catalogSlug: string): string | null {
  return defaultLink(catalogSlug)?.quote ?? null;
}

/**
 * The configurator for a catalog product: the admin link, else the default list. The default preset is kept
 * only when the admin link points to the same configurator. Never throws.
 */
export async function loadQuoteLink(supabase: SupabaseClient | null, product: { id: string; slug: string }): Promise<QuoteLink | null> {
  const fallback = defaultLink(product.slug);
  if (supabase) {
    try {
      const { data, error } = await supabase.from("catalog_quote_links").select("quote_product_slug").eq("catalog_product_id", product.id).maybeSingle();
      const linked = !error ? (data?.quote_product_slug as string | undefined) : undefined;
      if (linked) return fallback?.quote === linked ? fallback : { quote: linked };
    } catch {
      // Table not there yet: use the default.
    }
  }
  return fallback;
}

/** The configurator slug only (see loadQuoteLink). */
export async function loadQuoteSlug(supabase: SupabaseClient | null, product: { id: string; slug: string }): Promise<string | null> {
  return (await loadQuoteLink(supabase, product))?.quote ?? null;
}

/** Every catalog product's quote link at once (for routes that check what the browser sends). */
export async function quoteSlugAllowed(supabase: SupabaseClient | null, quoteSlug: string): Promise<boolean> {
  if (Object.values(QUOTE_PRODUCTS).some((l) => l.quote === quoteSlug)) return true;
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.from("catalog_quote_links").select("catalog_product_id").eq("quote_product_slug", quoteSlug).limit(1);
    return !error && (data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}
