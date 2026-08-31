"use client";

import { useEffect, useState } from "react";
import { buildCatalogCategoryCards, normalizeProductRow } from "@/features/catalog/queries";
import type { CatalogCategoryCard, CatalogProductRow } from "@/features/catalog/types";
import { CATALOG_PRODUCT_SELECT } from "@/features/catalog/types";
import { createSupabaseBrowserClient, hasSupabaseEnv } from "@/lib/supabase/client";

/** Refresh category cover images from Supabase so stale SSG pages pick up CMS image changes. */
export function useLiveCategoryCards(initial: CatalogCategoryCard[]) {
  const [categories, setCategories] = useState(initial);

  useEffect(() => {
    setCategories(initial);
  }, [initial]);

  useEffect(() => {
    if (!hasSupabaseEnv()) return;

    let cancelled = false;
    const supabase = createSupabaseBrowserClient();

    void (async () => {
      const [categoriesResult, productsResult] = await Promise.all([
        supabase
          .from("catalog_categories")
          .select("id,slug,name,sort_order,featured_product_id")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("catalog_products")
          .select(CATALOG_PRODUCT_SELECT)
          .eq("published", true)
          .order("sort_order", { ascending: true }),
      ]);

      if (cancelled || categoriesResult.error || productsResult.error) return;

      const categoryRows = categoriesResult.data ?? [];
      if (categoryRows.length === 0) return;

      const products = (productsResult.data ?? []).map((row) =>
        normalizeProductRow(row as CatalogProductRow),
      );

      setCategories(buildCatalogCategoryCards(categoryRows, products));
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return categories;
}
