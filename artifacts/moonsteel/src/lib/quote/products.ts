/**
 * Website catalog products that have a configurator. Key: catalog product slug (website), value: product
 * slug in the quote service (Link2Tax, Company > Website). Add a line here when a product gets its configurator.
 */
export const QUOTE_PRODUCTS: Record<string, string> = {
  "stainless-steel-work-table": "work-table",
};

export function quoteSlugForCatalogSlug(catalogSlug: string): string | null {
  return Object.prototype.hasOwnProperty.call(QUOTE_PRODUCTS, catalogSlug) ? QUOTE_PRODUCTS[catalogSlug]! : null;
}
