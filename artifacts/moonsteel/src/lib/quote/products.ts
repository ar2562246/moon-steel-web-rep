import type { SupabaseClient } from "@supabase/supabase-js";

/** A catalog product's configurator in the quote service (Link2Tax, Company > Website), and how it starts. */
export type QuoteLink = { quote: string; preset?: Record<string, unknown> };

/**
 * Default links, used when a product has no link saved in the admin (Catalog > product > Quote configurator).
 * `preset` is applied to the configurator's defaults when the form opens, so each catalog variant starts as
 * what its page shows (for example no undershelf), at a common size from size-presets.ts. Products not listed here are
 * added to the quote as listed.
 */
export const QUOTE_PRODUCTS: Record<string, QuoteLink> = {
  "stainless-steel-work-table": { quote: "work-table", preset: { length: 1067, width: 610, height: 864 } },
  "work-table-without-under-shelf": { quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: false, over_shelf_enabled: false } },
  "work-table-with-1-under-shelf": { quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: true, under_shelf_qty: 1, over_shelf_enabled: false } },
  "work-table-with-2-under-shelves": { quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: true, under_shelf_qty: 2, over_shelf_enabled: false } },
  "work-table-with-1-under-shelf-and-1-over-shelf": { quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: true, under_shelf_qty: 1, over_shelf_enabled: true, over_shelf_qty: 1 } },
  "work-table-with-2-under-shelf-and-2-over-shelf": { quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: true, under_shelf_qty: 2, over_shelf_enabled: true, over_shelf_qty: 2 } },
  "counter-with-sliding-doors": { quote: "work-counter", preset: { length: 1067, width: 610, height: 864, doors_enabled: true, door_kind: "sliding", over_shelf_enabled: false } },
  "counter-with-flap-doors": { quote: "work-counter", preset: { length: 1067, width: 610, height: 864, doors_enabled: true, door_kind: "flap", over_shelf_enabled: false } },
  "wall-cabinet-with-sliding-doors": { quote: "wall-cabinet", preset: { length: 914, width: 381, height: 711, doors_enabled: true, door_kind: "sliding" } },
  "wall-cabinet-with-flap-doors": { quote: "wall-cabinet", preset: { length: 914, width: 381, height: 711, doors_enabled: true, door_kind: "flap" } },
  "hand-wash-sink": { quote: "hand-wash-sink", preset: { length: 432, width: 381, height: 864 } },
  // 24″ × 24″ × 24″ janitorial sink: a sink table with one bowl, no shelves.
  "mop-sink": { quote: "sink-table", preset: { length: 610, width: 610, height: 610, under_shelf_enabled: false, over_shelf_enabled: false, sinks: [{ length: 500, width: 500, height: 300 }] } },
  "wall-shelf": { quote: "wall-shelf", preset: { length: 1067, width: 305, height: 305 } },
  // 25″ dia × 32″ high with a hinged half-open lid.
  "stainless-steel-cylindrical-container-25-dia-x-32-height-with-half-open-lid-heavy-duty-hinges": { quote: "waste-bin", preset: { diameter: 635, height: 813, lid_enabled: true, wheel_hardware: "none" } },
  "racks-for-storage": { quote: "storage-rack", preset: { length: 1067, width: 610, height: 1829 } },
  "single-tray-trolley": { quote: "tray-trolley", preset: { length: 914, width: 610, height: 914, frame_kind: "single" } },
  "double-tray-trolley": { quote: "tray-trolley", preset: { length: 914, width: 610, height: 914, frame_kind: "double" } },
  // Drains: one configurator; interlocking strips vs a sheet top.
  "ss-304-interlocking-box-drain-grating-with-drainage-channel": {
    quote: "floor-grating",
    preset: { length: 1000, width: 300, top_kind: "strip", height: 25, grid_size: 25, top_thickness: 1.5, bottom_kind: "drain_tray", drain_tray_thickness: 1.5 },
  },
  "drain-channel": { quote: "floor-grating", preset: { length: 1000, width: 200, top_kind: "sheet", bottom_kind: "drain_tray" } },
  "floor-grating-drain-channel": { quote: "floor-grating", preset: { length: 1000, width: 300, top_kind: "sheet", top_thickness: 6, bottom_kind: "drain_tray", drain_tray_thickness: 1.5 } },
  "exhaust-hood-wall-mounted": { quote: "exhaust-hood", preset: { length: 1067, width: 914, height: 610, mount: "wall" } },
  "exhaust-hood-island-type": { quote: "exhaust-hood", preset: { length: 1067, width: 914, height: 610, mount: "island" } },
  // Grease traps: one configurator (company recipe S.S. Grease Trap); compartments = strainer buckets.
  // Small 22″ × 15″ × 12″ and medium 24″ × 18″ × 18″ have one bucket; large 48″ × 24″ × 24″ has two.
  "grease-trap-grease-interceptor": { quote: "grease-trap", preset: { length: 559, width: 381, height: 305, compartments: 1 } },
  "stainless-steel-grease-trap-33-gpm": { quote: "grease-trap", preset: { length: 610, width: 457, height: 457, compartments: 1 } },
  "grease-trap-large": { quote: "grease-trap", preset: { length: 1219, width: 610, height: 610, compartments: 2 } },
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
