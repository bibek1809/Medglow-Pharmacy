-- MedGlow: complete database setup in one file (all 6 files from supabase/migrations, in order).
-- Supabase -> SQL Editor -> New query -> paste everything -> Run.
-- Safe to run more than once. If any line fails, nothing is changed.
begin;

-- ===== 20260904000000_ensure_admin_reports.sql =====
create table if not exists public.admin_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null unique,
  total_sales numeric(12,2) not null default 0 check (total_sales >= 0),
  total_customers integer not null default 0 check (total_customers >= 0),
  offline_customers integer not null default 0 check (offline_customers >= 0),
  online_customers integer not null default 0 check (online_customers >= 0),
  offline_sales numeric(12,2) not null default 0 check (offline_sales >= 0),
  tiktok_customers integer not null default 0 check (tiktok_customers >= 0),
  tiktok_sales numeric(12,2) not null default 0 check (tiktok_sales >= 0),
  instagram_customers integer not null default 0 check (instagram_customers >= 0),
  instagram_sales numeric(12,2) not null default 0 check (instagram_sales >= 0),
  whatsapp_customers integer not null default 0 check (whatsapp_customers >= 0),
  whatsapp_sales numeric(12,2) not null default 0 check (whatsapp_sales >= 0),
  expenses numeric(12,2) not null default 0 check (expenses >= 0),
  online_percentage numeric(6,2) generated always as (case when total_sales > 0 then greatest(0, least(100, ((tiktok_sales + instagram_sales + whatsapp_sales) / total_sales) * 100)) else 0 end) stored,
  offline_percentage numeric(6,2) generated always as (case when total_sales > 0 then greatest(0, least(100, (offline_sales / total_sales) * 100)) else 0 end) stored,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  notes text
);
create index if not exists admin_reports_report_date_idx on public.admin_reports(report_date desc);
create index if not exists admin_reports_created_by_idx on public.admin_reports(created_by);
alter table public.admin_reports enable row level security;
drop policy if exists admin_reports_admin_all on public.admin_reports;
create policy admin_reports_admin_all on public.admin_reports for all to authenticated using (coalesce((select auth.jwt() -> 'app_metadata' ->> 'is_admin'), 'false') = 'true') with check (coalesce((select auth.jwt() -> 'app_metadata' ->> 'is_admin'), 'false') = 'true');
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.admin_reports to authenticated, service_role;
notify pgrst, 'reload schema';

comment on table public.admin_reports is 'MedGlow daily reporting ledger. Canonical dates are Gregorian; UI converts to Bikram Sambat.'; 
-- This migration is idempotent and safe to run in every environment.

-- ===== 20261215000000_create_catalog_products.sql =====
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

-- ===== 20261216000000_orders_whatsapp_and_rls.sql =====
-- MedGlow: website orders, WhatsApp alert tracking, and row level security.
-- Idempotent: safe to run more than once (Supabase → SQL Editor → paste → Run).

create table if not exists public.website_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (customer_phone ~ '^[0-9]{10,15}$'),
  location text not null check (char_length(location) between 3 and 300),
  landmark text not null default '' check (char_length(landmark) <= 200),
  note text not null default '' check (char_length(note) <= 500),
  payment_method text not null default 'whatsapp',
  items jsonb not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  status text not null default 'received' check (status in ('received', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
  status_history jsonb not null default '[]'::jsonb,
  alert_status text not null default 'pending' check (alert_status in ('pending', 'sent', 'partial', 'failed', 'not_configured')),
  alert_results jsonb not null default '[]'::jsonb,
  alert_attempts integer not null default 0,
  claimed_by_phone text,
  claimed_by_name text,
  claimed_at timestamptz,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.website_orders drop constraint if exists website_orders_payment_method_check;
alter table public.website_orders add constraint website_orders_payment_method_check check (payment_method in ('whatsapp', 'cod', 'esewa', 'khalti', 'bank'));
alter table public.website_orders alter column payment_method set default 'whatsapp';
create index if not exists website_orders_created_idx on public.website_orders (created_at desc);
create index if not exists website_orders_status_idx on public.website_orders (status);

create table if not exists public.whatsapp_events (
  message_id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.website_orders enable row level security;
alter table public.whatsapp_events enable row level security;
revoke all on public.website_orders from anon, authenticated;
revoke all on public.whatsapp_events from anon, authenticated;
grant select, insert, update, delete on public.website_orders to service_role;
grant select, insert, update, delete on public.whatsapp_events to service_role;

-- Row level security for the older tables. Public visitors may only read brand logos and news.
-- Admin = app_metadata.is_admin or the shop admin e-mail.
do $$
declare admin_check text := '(coalesce((auth.jwt() -> ''app_metadata'' ->> ''is_admin''), ''false'') = ''true'' or lower(auth.jwt() ->> ''email'') = ''pharmacymedglow@gmail.com'')';
begin
  if to_regclass('public.brand_listing') is not null then
    execute 'alter table public.brand_listing enable row level security';
    execute 'drop policy if exists brand_listing_public_read on public.brand_listing';
    execute 'create policy brand_listing_public_read on public.brand_listing for select to anon, authenticated using (true)';
    execute 'drop policy if exists brand_listing_admin_write on public.brand_listing';
    execute 'create policy brand_listing_admin_write on public.brand_listing for all to authenticated using (' || admin_check || ') with check (' || admin_check || ')';
  end if;
  if to_regclass('public.news') is not null then
    execute 'alter table public.news enable row level security';
    execute 'drop policy if exists news_public_read on public.news';
    execute 'create policy news_public_read on public.news for select to anon, authenticated using (true)';
    execute 'drop policy if exists news_admin_write on public.news';
    execute 'create policy news_admin_write on public.news for all to authenticated using (' || admin_check || ') with check (' || admin_check || ')';
  end if;
  if to_regclass('public.inquiries') is not null then
    execute 'alter table public.inquiries enable row level security';
    execute 'drop policy if exists inquiries_admin_all on public.inquiries';
    execute 'create policy inquiries_admin_all on public.inquiries for all to authenticated using (' || admin_check || ') with check (' || admin_check || ')';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ===== 20261217000000_customer_accounts.sql =====
-- MedGlow: the saved cart of customers who sign in with Google.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).

create table if not exists public.customer_carts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 20000),
  updated_at timestamptz not null default now()
);

-- Customers can only reach their own cart.
alter table public.customer_carts enable row level security;
revoke all on public.customer_carts from anon, authenticated;
grant select, insert, update, delete on public.customer_carts to authenticated;
grant select, insert, update, delete on public.customer_carts to service_role;
drop policy if exists customer_carts_own on public.customer_carts;
create policy customer_carts_own on public.customer_carts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Which signed-in customer placed an order. Empty for guests.
alter table if exists public.website_orders add column if not exists user_id uuid references auth.users (id) on delete set null;

notify pgrst, 'reload schema';

-- ===== 20261218000000_camps.sql =====
-- MedGlow: health camps and their bookings.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).

create table if not exists public.camps (
  id text primary key,
  camp_date date,
  camp_time text not null default '' check (char_length(camp_time) <= 80),
  place text not null default '' check (char_length(place) <= 200),
  is_open boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.camps (id) values ('blood-test'), ('skin'), ('dental') on conflict (id) do nothing;

create table if not exists public.camp_bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique,
  camp_id text not null references public.camps (id),
  camp_date date,
  user_id uuid references auth.users (id) on delete set null,
  email text not null default '' check (char_length(email) <= 320),
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  age integer not null check (age between 0 and 120),
  address text not null check (char_length(address) between 2 and 200),
  preferred_time text not null default '' check (char_length(preferred_time) <= 40),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'new' check (status in ('new', 'confirmed', 'attended', 'missed', 'cancelled')),
  handled_by_phone text,
  handled_by_name text,
  alert_status text not null default 'pending' check (alert_status in ('pending', 'sent', 'partial', 'failed', 'not_configured')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists camp_bookings_created_idx on public.camp_bookings (created_at desc);
create index if not exists camp_bookings_user_idx on public.camp_bookings (user_id);
-- The same person cannot be booked twice for the same camp by one account.
create unique index if not exists camp_bookings_once_idx on public.camp_bookings (user_id, camp_id, lower(full_name)) where status in ('new', 'confirmed');

-- Only the website server can read or change these tables. It checks the login first.
alter table public.camps enable row level security;
alter table public.camp_bookings enable row level security;
revoke all on public.camps from anon, authenticated;
revoke all on public.camp_bookings from anon, authenticated;
grant select, insert, update, delete on public.camps to service_role;
grant select, insert, update, delete on public.camp_bookings to service_role;

notify pgrst, 'reload schema';

-- ===== 20261219000000_news_brands_inquiries.sql =====
-- MedGlow: notices, brand logos and messages from the contact form.
-- Run this in the supabase-amber-jacket project: SQL Editor -> New query -> paste everything -> Run.
-- Idempotent: safe to run more than once. It never deletes data.

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  news_title text not null check (char_length(news_title) between 1 and 500),
  headline text check (char_length(headline) <= 1000),
  picture_link text check (char_length(picture_link) <= 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_listing (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  logo_url text not null check (char_length(logo_url) <= 1000),
  type text not null default 'brand' check (type in ('brand', 'listing')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  message text not null,
  product_interest text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- An older inquiries table may miss a column, or ask for an email that the form does not collect.
alter table public.inquiries add column if not exists email text;
alter table public.inquiries add column if not exists phone text;
alter table public.inquiries add column if not exists product_interest text;
alter table public.inquiries add column if not exists status text default 'pending';
alter table public.inquiries add column if not exists created_at timestamptz default now();
alter table public.inquiries add column if not exists updated_at timestamptz default now();
alter table public.inquiries alter column email drop not null;

create index if not exists news_created_idx on public.news (created_at desc);
create index if not exists inquiries_created_idx on public.inquiries (created_at desc);

-- Only the website server can read or change these tables. It checks the admin login first.
alter table public.news enable row level security;
alter table public.brand_listing enable row level security;
alter table public.inquiries enable row level security;
revoke all on public.news from anon, authenticated;
revoke all on public.brand_listing from anon, authenticated;
revoke all on public.inquiries from anon, authenticated;
grant select, insert, update, delete on public.news to service_role;
grant select, insert, update, delete on public.brand_listing to service_role;
grant select, insert, update, delete on public.inquiries to service_role;

notify pgrst, 'reload schema';

commit;

-- ===== 20261220000000_blog.sql =====
-- MedGlow: blog posts (guides, myths and news), written in Admin -> Blog.
-- Run this in the supabase-amber-jacket project: SQL Editor -> New query -> paste everything -> Run.
-- Idempotent: safe to run more than once. It never deletes data.

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title text not null check (char_length(title) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 300),
  body text not null check (char_length(body) between 1 and 20000),
  category text not null default 'guide' check (category in ('guide', 'myth', 'news')),
  picture text not null default '' check (char_length(picture) <= 1000),
  source_name text not null default '' check (char_length(source_name) <= 160),
  source_url text not null default '' check (char_length(source_url) <= 500),
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists blog_posts_published_idx on public.blog_posts (is_published, published_at desc);

-- Only the website server can read or change this table. It checks the admin login first.
alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from anon, authenticated;
grant select, insert, update, delete on public.blog_posts to service_role;

notify pgrst, 'reload schema';

-- ===== 20261221000000_camp_dates_and_repeats.sql =====
-- MedGlow: camps that the team can add, with one or more days, a pop-up and a picture,
-- and no repeated orders or bookings. It only adds columns and indexes. No booking or order is changed or deleted,
-- except that each booking now also keeps the name of its camp.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

alter table public.camps add column if not exists title text not null default '' check (char_length(title) <= 80);
alter table public.camps add column if not exists about text not null default '' check (char_length(about) <= 400);
alter table public.camps add column if not exists camp_end date;
alter table public.camps add column if not exists show_popup boolean not null default true;
alter table public.camps add column if not exists picture text not null default '' check (char_length(picture) <= 2000);

update public.camps as c set title = t.title, about = t.about
from (values
  ('blood-test', 'Blood Test Camp', 'Give a blood sample for routine tests. Our team tells you which tests, the price and whether to come with an empty stomach.'),
  ('skin', 'Free Skin Camp', 'Show your skin problem and get advice on daily care. Bring the products or medicines you use now.'),
  ('dental', 'Free Dental Camp', 'Have your teeth and gums checked and learn how to care for them at home. Children are welcome with a parent.')
) as t(id, title, about)
where c.id = t.id and c.title = '';

alter table public.camp_bookings add column if not exists camp_title text not null default '';
alter table public.camp_bookings add column if not exists camp_end date;
update public.camp_bookings as b set camp_title = c.title from public.camps as c where c.id = b.camp_id and b.camp_title = '';

-- One account books the same person once for each camp date, so the next camp can be booked again.
drop index if exists public.camp_bookings_once_idx;
create unique index if not exists camp_bookings_once_idx on public.camp_bookings (user_id, camp_id, coalesce(camp_date, date '1970-01-01'), lower(full_name)) where status in ('new', 'confirmed');

-- The same customer cannot send the same order twice on one day. The website fills in this key.
alter table public.website_orders add column if not exists once_key text;
create unique index if not exists website_orders_once_idx on public.website_orders (once_key) where status not in ('cancelled', 'delivered');
create index if not exists website_orders_user_idx on public.website_orders (user_id, created_at desc);

notify pgrst, 'reload schema';
commit;
