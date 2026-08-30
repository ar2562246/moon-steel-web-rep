"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient, hasSupabaseEnv } from "@/lib/supabase/client";
import { getCatalogProductImages } from "@/features/catalog/paths";
import type { CatalogProduct } from "@/features/catalog/types";

/** Refresh gallery URLs from Supabase so stale SSG pages pick up CMS image changes. */
export function useLiveProductImages(
  slug: string,
  product: Pick<CatalogProduct, "image_url" | "image_urls">,
) {
  const initial = getCatalogProductImages(product);
  const [images, setImages] = useState(initial);

  useEffect(() => {
    setImages(getCatalogProductImages(product));
  }, [product.image_url, product.image_urls, slug]);

  useEffect(() => {
    if (!hasSupabaseEnv()) return;

    let cancelled = false;
    const supabase = createSupabaseBrowserClient();

    void supabase
      .from("catalog_products")
      .select("image_url,image_urls")
      .eq("slug", slug)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const next = getCatalogProductImages(data);
        if (next.length > 0) setImages(next);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return images;
}
