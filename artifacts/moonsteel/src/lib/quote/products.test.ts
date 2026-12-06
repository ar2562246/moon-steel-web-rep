import { describe, expect, it } from "vitest";
import { quoteSlugForCatalogSlug } from "./products";

describe("quoteSlugForCatalogSlug", () => {
  it("maps configured products only", () => {
    expect(quoteSlugForCatalogSlug("stainless-steel-work-table")).toBe("work-table");
    expect(quoteSlugForCatalogSlug("grease-trap-large")).toBeNull();
    expect(quoteSlugForCatalogSlug("constructor")).toBeNull();
    expect(quoteSlugForCatalogSlug("__proto__")).toBeNull();
  });
});
