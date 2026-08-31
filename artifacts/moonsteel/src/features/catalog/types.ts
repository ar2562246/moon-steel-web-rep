export type CatalogCategory = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  sort_order: number;
  published: boolean;
  /** Product whose cover image is shown on homepage category cards. */
  featured_product_id: string | null;
  created_at: string;
  updated_at?: string;
};

export type CatalogProductAvailability = "in_stock" | "out_of_stock" | "preorder" | "available_for_order";

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  details: string;
  image_url: string;
  image_urls?: string[];
  sort_order: number;
  published: boolean;
  sku?: string | null;
  price?: number | null;
  currency?: string | null;
  availability?: CatalogProductAvailability | null;
  created_at: string;
  updated_at?: string;
  categories: CatalogCategorySummary[];
  path: string;
};

export type CatalogCategorySummary = Pick<CatalogCategory, "id" | "slug" | "name">;

export type CatalogCategoryForCards = CatalogCategorySummary & {
  featured_product_id?: string | null;
};

export type CatalogCategoryCard = CatalogCategorySummary & {
  /** Primary cover (first candidate). Kept for backwards compatibility. */
  image_url: string;
  /** Ordered fallbacks from products in this category (by sort order). */
  image_urls: string[];
};

export const CATALOG_CATEGORY_SELECT =
  "id,slug,name,description,sort_order,published,featured_product_id,created_at,updated_at";

export const CATALOG_PRODUCT_SELECT = `
  id,slug,name,details,image_url,image_urls,sort_order,published,sku,price,currency,availability,created_at,updated_at,
  catalog_product_categories (
    catalog_categories (
      id, slug, name
    )
  )
`;

export type CatalogProductRow = Omit<CatalogProduct, "categories" | "path"> & {
  catalog_product_categories?: {
    catalog_categories: CatalogCategorySummary | CatalogCategorySummary[] | null;
  }[];
};
