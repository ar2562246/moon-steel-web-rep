-- Optional product whose image is used for homepage category cards.
alter table public.catalog_categories
  add column if not exists featured_product_id uuid
  references public.catalog_products(id) on delete set null;

create index if not exists catalog_categories_featured_product_idx
  on public.catalog_categories (featured_product_id)
  where featured_product_id is not null;
