begin;
create table if not exists public.catalog_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) between 1 and 180),
  name text not null check (char_length(name) between 1 and 200),
  brand text not null check (char_length(brand) between 1 and 120),
  category text not null check (category in ('skincare', 'baby-care', 'wellness', 'personal-care')),
  description text not null default '',
  image text not null default '',
  price numeric(12,2) check (price is null or price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  in_stock boolean not null default true,
  featured boolean not null default false,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.catalog_products enable row level security;
revoke all on public.catalog_products from anon, authenticated;
grant select, insert, update, delete on public.catalog_products to service_role;
commit;
