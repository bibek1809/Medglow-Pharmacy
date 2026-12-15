begin;
create table if not exists public.catalog_products (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  slug text not null unique check (char_length(slug) between 1 and 180),
  name text not null check (char_length(name) between 1 and 200),
  brand text not null default '' check (char_length(brand) <= 120),
  category text not null default 'skincare',
  subcategory text not null default '' check (char_length(subcategory) <= 180),
  key_ingredients text not null default '',
  size text not null default '' check (char_length(size) <= 120),
  description text not null default '',
  how_to_use text not null default '',
  image text not null default '',
  price numeric(12,2) check (price is null or price >= 0),
  currency text not null default 'NPR' check (currency ~ '^[A-Z]{3}$'),
  in_stock boolean not null default true,
  pos_codes text not null default '',
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  featured boolean not null default false,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.catalog_products add column if not exists external_id text;
alter table public.catalog_products add column if not exists subcategory text not null default '';
alter table public.catalog_products add column if not exists key_ingredients text not null default '';
alter table public.catalog_products add column if not exists size text not null default '';
alter table public.catalog_products add column if not exists how_to_use text not null default '';
alter table public.catalog_products add column if not exists currency text not null default 'NPR';
alter table public.catalog_products add column if not exists pos_codes text not null default '';
alter table public.catalog_products alter column brand set default '';
update public.catalog_products set brand = '' where brand is null;
alter table public.catalog_products alter column brand set not null;
alter table public.catalog_products drop constraint if exists catalog_products_brand_check;
alter table public.catalog_products add constraint catalog_products_brand_check check (char_length(brand) <= 120);
alter table public.catalog_products drop constraint if exists catalog_products_category_check;
alter table public.catalog_products add constraint catalog_products_category_check check (category in ('skincare', 'baby-care', 'wellness', 'personal-care'));
create unique index if not exists catalog_products_external_id_unique on public.catalog_products (external_id) where external_id is not null and external_id <> '';

alter table public.catalog_products enable row level security;
revoke all on public.catalog_products from anon, authenticated;
grant select, insert, update, delete on public.catalog_products to service_role;
commit;
