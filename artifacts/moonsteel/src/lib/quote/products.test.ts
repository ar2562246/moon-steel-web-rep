import { describe, expect, it } from "vitest";
import { loadQuoteLink, loadQuoteSlug, quoteSlugAllowed, quoteSlugForCatalogSlug } from "./products";

describe("quote product links", () => {
  it("fallback list only", () => {
    expect(quoteSlugForCatalogSlug("stainless-steel-work-table")).toBe("work-table");
    expect(quoteSlugForCatalogSlug("grease-trap-large")).toBeNull();
    expect(quoteSlugForCatalogSlug("__proto__")).toBeNull();
  });
  it("admin link wins; a missing table falls back", async () => {
    const db = (row: unknown, error: unknown = null) =>
      ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error }) }) }) }) }) as never;
    expect(await loadQuoteSlug(db({ quote_product_slug: "wall-shelf" }), { id: "1", slug: "x" })).toBe("wall-shelf");
    expect(await loadQuoteSlug(db(null, { message: "relation does not exist" }), { id: "1", slug: "stainless-steel-work-table" })).toBe("work-table");
    expect(await loadQuoteSlug(null, { id: "1", slug: "x" })).toBeNull();
  });
  it("allowed slugs", async () => {
    expect(await quoteSlugAllowed(null, "work-table")).toBe(true);
    expect(await quoteSlugAllowed(null, "wall-shelf")).toBe(false);
  });
  it("catalog variants start from their preset; an admin link to another configurator drops it", async () => {
    const db = (row: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }) as never;
    const variant = { id: "1", slug: "work-table-without-under-shelf" };
    expect(await loadQuoteLink(null, variant)).toEqual({ quote: "work-table", preset: { under_shelf_enabled: false, over_shelf_enabled: false } });
    expect((await loadQuoteLink(db({ quote_product_slug: "work-table" }), variant))?.preset).toEqual({ under_shelf_enabled: false, over_shelf_enabled: false });
    expect(await loadQuoteLink(db({ quote_product_slug: "work-counter" }), variant)).toEqual({ quote: "work-counter" });
    expect(await loadQuoteLink(null, { id: "2", slug: "grease-trap-large" })).toBeNull();
  });
});
