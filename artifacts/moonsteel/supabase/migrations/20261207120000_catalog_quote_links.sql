-- Links a catalog product to a configurator product in the Link2Tax quote service.
-- A product with a link shows the configurator; without one, visitors add it to the quote as it is.
create table if not exists public.catalog_quote_links (
  catalog_product_id uuid primary key references public.catalog_products(id) on delete cascade,
  quote_product_slug text not null check (quote_product_slug ~ '^[a-z][a-z0-9_-]{0,79}$'),
  updated_at timestamptz not null default now()
);

alter table public.catalog_quote_links enable row level security;

drop policy if exists "Public read catalog quote links" on public.catalog_quote_links;
create policy "Public read catalog quote links"
  on public.catalog_quote_links for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins manage catalog quote links" on public.catalog_quote_links;
create policy "Admins manage catalog quote links"
  on public.catalog_quote_links for all
  to authenticated
  using (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'))
  with check (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
