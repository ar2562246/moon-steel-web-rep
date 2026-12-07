import { describe, expect, it } from "vitest";
import { loadQuoteLink, loadQuoteSlug, quoteSlugAllowed, quoteSlugForCatalogSlug } from "./products";

describe("quote product links", () => {
  it("fallback list only", () => {
    expect(quoteSlugForCatalogSlug("stainless-steel-work-table")).toBe("work-table");
    expect(quoteSlugForCatalogSlug("custom-fabrication")).toBeNull();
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
    expect(await quoteSlugAllowed(null, "over-shelf")).toBe(false);
  });
  it("catalog variants start from their preset; an admin link to another configurator drops it", async () => {
    const db = (row: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }) as never;
    const variant = { id: "1", slug: "work-table-without-under-shelf" };
    expect(await loadQuoteLink(null, variant)).toEqual({ quote: "work-table", preset: { length: 1067, width: 610, height: 864, under_shelf_enabled: false, over_shelf_enabled: false } });
    expect((await loadQuoteLink(db({ quote_product_slug: "work-table" }), variant))?.preset).toEqual({ length: 1067, width: 610, height: 864, under_shelf_enabled: false, over_shelf_enabled: false });
    expect(await loadQuoteLink(db({ quote_product_slug: "work-counter" }), variant)).toEqual({ quote: "work-counter" });
    expect(await loadQuoteLink(null, { id: "2", slug: "custom-fabrication" })).toBeNull();
  });
  it("grease traps share one configurator: small and medium with one bucket, large with two", async () => {
    const small = await loadQuoteLink(null, { id: "1", slug: "grease-trap-grease-interceptor" });
    const medium = await loadQuoteLink(null, { id: "2", slug: "stainless-steel-grease-trap-33-gpm" });
    const large = await loadQuoteLink(null, { id: "3", slug: "grease-trap-large" });
    expect([small?.quote, medium?.quote, large?.quote]).toEqual(["grease-trap", "grease-trap", "grease-trap"]);
    expect(small?.preset).toEqual({ length: 559, width: 381, height: 305, compartments: 1 });
    expect(medium?.preset).toEqual({ length: 610, width: 457, height: 457, compartments: 1 });
    expect(large?.preset).toEqual({ length: 1219, width: 610, height: 610, compartments: 2 });
    expect(await quoteSlugAllowed(null, "grease-trap")).toBe(true);
  });
});
