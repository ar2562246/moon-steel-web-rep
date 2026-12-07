import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Fallback links used when a product has no link saved in the admin (Catalog > product > Quote configurator).
 * Key: catalog product slug, value: product slug in the quote service (Link2Tax, Company > Website).
 */
export const QUOTE_PRODUCTS: Record<string, string> = {
  "stainless-steel-work-table": "work-table",
};

export function quoteSlugForCatalogSlug(catalogSlug: string): string | null {
  return Object.prototype.hasOwnProperty.call(QUOTE_PRODUCTS, catalogSlug) ? QUOTE_PRODUCTS[catalogSlug]! : null;
}

/** The configurator linked to a catalog product: the admin link, else the fallback list. Never throws. */
export async function loadQuoteSlug(supabase: SupabaseClient | null, product: { id: string; slug: string }): Promise<string | null> {
  if (supabase) {
    try {
      const { data, error } = await supabase.from("catalog_quote_links").select("quote_product_slug").eq("catalog_product_id", product.id).maybeSingle();
      if (!error && data?.quote_product_slug) return data.quote_product_slug as string;
    } catch {
      // Table not there yet: use the fallback.
    }
  }
  return quoteSlugForCatalogSlug(product.slug);
}

/** Every catalog product's quote link at once (for routes that check what the browser sends). */
export async function quoteSlugAllowed(supabase: SupabaseClient | null, quoteSlug: string): Promise<boolean> {
  if (Object.values(QUOTE_PRODUCTS).includes(quoteSlug)) return true;
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.from("catalog_quote_links").select("catalog_product_id").eq("quote_product_slug", quoteSlug).limit(1);
    return !error && (data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}
