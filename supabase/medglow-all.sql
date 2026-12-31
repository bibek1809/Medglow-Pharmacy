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

-- ===== 20261226000000_deleted_orders.sql =====
-- MedGlow: orders that the team moved to "Deleted" in Admin, and carts that the team removed from its list.
-- It only adds three columns and an index. No order or cart is changed or deleted.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

alter table public.website_orders add column if not exists deleted_at timestamptz;
alter table public.website_orders add column if not exists deleted_by text;
create index if not exists website_orders_deleted_idx on public.website_orders (deleted_at);

-- The cart as it was when the team removed it from "Carts not ordered". It shows again after the customer changes it.
alter table public.customer_carts add column if not exists hidden_items jsonb;

notify pgrst, 'reload schema';
commit;

-- ===== 20261228000000_staff.sql =====
-- MedGlow: staff portal. Employees, check-in, leave, public holidays and the weekly schedule.
-- It only adds new tables. No customer, order or product is changed or deleted.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

create table if not exists public.staff_settings (
  id smallint primary key default 1 check (id = 1),
  hours_per_day numeric(4, 2) not null default 8 check (hours_per_day between 1 and 16),
  annual_leave numeric(4, 1) not null default 18 check (annual_leave between 0 and 365),
  sick_leave numeric(4, 1) not null default 12 check (sick_leave between 0 and 365),
  -- Internet addresses of the shop Wi-Fi: [{"address", "saved_at", "saved_by"}]
  shop_networks jsonb not null default '[]'::jsonb check (jsonb_typeof(shop_networks) = 'array' and pg_column_size(shop_networks) < 8000),
  updated_at timestamptz not null default now()
);
insert into public.staff_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.staff_holidays (
  day date primary key,
  name text not null check (char_length(name) between 1 and 80)
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  email text not null check (char_length(email) <= 254 and email = lower(email)),
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null default '' check (phone = '' or phone ~ '^[0-9]{10,15}$'),
  address text not null default '' check (char_length(address) <= 200),
  emergency_contact text not null default '' check (char_length(emergency_contact) <= 120),
  job_title text not null default '' check (char_length(job_title) <= 80),
  level text not null default 'associate' check (level in ('head', 'senior', 'associate')),
  joined_on date not null,
  tracked_from date not null, -- days before this are never counted as absent
  weekly_off smallint check (weekly_off between 0 and 6), -- usual day off: 0 = Sunday, 6 = Saturday, empty = no weekly day off. The schedule can choose another day.
  annual_leave numeric(4, 1) not null default 18 check (annual_leave between 0 and 365),
  sick_leave numeric(4, 1) not null default 12 check (sick_leave between 0 and 365),
  is_active boolean not null default true,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists employees_email_idx on public.employees (email);

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  work_date date not null,
  check_in timestamptz not null,
  check_out timestamptz,
  in_at_shop boolean not null default false,
  out_at_shop boolean,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  decided_by text not null default '',
  note text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now(),
  unique (employee_id, work_date),
  check (check_out is null or check_out >= check_in)
);
create index if not exists staff_attendance_date_idx on public.staff_attendance (work_date);
create index if not exists staff_attendance_waiting_idx on public.staff_attendance (status) where status = 'waiting';

create table if not exists public.staff_leave (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  kind text not null check (kind in ('annual', 'sick', 'unpaid')),
  half text not null default '' check (half in ('', 'first', 'second')),
  start_date date not null,
  end_date date not null,
  days numeric(4, 1) not null check (days > 0 and days <= 120),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected', 'cancelled')),
  decided_by text not null default '',
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (half = '' or start_date = end_date)
);
create index if not exists staff_leave_employee_idx on public.staff_leave (employee_id, start_date desc);
-- A double tap cannot save the same request twice.
create unique index if not exists staff_leave_once_idx on public.staff_leave (employee_id, start_date, half) where status in ('waiting', 'approved');

-- What a person wishes for one week. It is used when the schedule is made.
create table if not exists public.staff_wishes (
  employee_id uuid not null references public.employees (id) on delete cascade,
  week_start date not null check (extract(dow from week_start) = 0),
  day_off smallint check (day_off between 0 and 6),
  shifts text not null default 'AAAAAAA' check (shifts ~ '^[AME]{7}$'), -- Sunday to Saturday: A = any, M = morning, E = evening
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (employee_id, week_start)
);

-- One row for each week, so a schedule is always saved as a whole. plan: {"<employee id>": ["morning", "off", ... 7 days]}
create table if not exists public.staff_schedules (
  week_start date primary key check (extract(dow from week_start) = 0),
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 60000),
  automatic boolean not null default false,
  made_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Only the website server can read or change these tables. It checks the login and the role first.
do $$
declare name text;
begin
  foreach name in array array['staff_settings', 'staff_holidays', 'employees', 'staff_attendance', 'staff_leave', 'staff_wishes', 'staff_schedules'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to service_role', name);
  end loop;
end $$;

-- Keeps the staff records small. The website calls this once a day with the first day of last month (Nepali calendar),
-- so last month, this month and next month stay. Everything older is deleted forever: check-ins, leave, wishes, schedules and holidays.
-- It never touches the staff list, orders, customers, products or sales reports, and never deletes the last 28 days.
create or replace function public.staff_clean_old(p_before date) returns integer
language plpgsql security invoker set search_path = '' as $$
declare limit_day date := least(p_before, current_date - 28); total integer := 0; n integer;
begin
  if p_before is null then raise exception 'a day is needed'; end if;
  delete from public.staff_attendance where work_date < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_leave where end_date < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_wishes where week_start + 6 < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_schedules where week_start + 6 < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_holidays where day < limit_day; get diagnostics n = row_count; total := total + n;
  return total;
end $$;
revoke all on function public.staff_clean_old(date) from public, anon, authenticated;
grant execute on function public.staff_clean_old(date) to service_role;

-- ===== 20261228210000_probation_and_friday_event.sql (the events themselves are only in the migration files) =====
-- Somebody new can be on probation. The schedule never leaves them alone in a shift.
alter table public.employees add column if not exists on_probation boolean not null default false;

-- ===== 20261229000000_part_time_and_wishes.sql =====
-- Part-time employees check in and out, but they are not on the weekly schedule.
alter table public.employees add column if not exists part_time boolean not null default false;
-- Who wrote a wish for somebody else.
alter table public.staff_wishes add column if not exists written_by text not null default '';

-- ===== 20261229100000_sales_record.sql =====
-- A small sales record that stays after a delivered order is erased: order number, dates, products and total.
-- It never holds a name, phone number, address or note. Safe to run more than once. It changes no order.
create table if not exists public.sales_records (
  order_number text primary key,
  ordered_at timestamptz not null,
  delivered_at timestamptz not null default now(),
  items jsonb not null default '[]'::jsonb,
  total numeric(12,2) not null
);
-- What the customer pays for the delivery. Empty: the team tells it on the phone.
alter table public.sales_records add column if not exists delivery_charge numeric(12,2);
alter table public.website_orders add column if not exists delivery_charge numeric(12,2);
alter table public.sales_records enable row level security;
revoke all on public.sales_records from anon, authenticated;
grant select, insert, update, delete on public.sales_records to service_role;

-- The database writes the record itself when an order becomes delivered, and takes it back when the status was a mistake.
create or replace function public.keep_sales_record() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.is_test then return null; end if;
  if new.status = 'delivered' then
    insert into public.sales_records (order_number, ordered_at, items, total, delivery_charge) values (new.order_number, new.created_at, new.items, new.subtotal, new.delivery_charge)
    on conflict (order_number) do nothing;
  else
    delete from public.sales_records where order_number = new.order_number;
  end if;
  return null;
end $$;
revoke all on function public.keep_sales_record() from public, anon, authenticated;
grant execute on function public.keep_sales_record() to service_role;
drop trigger if exists website_orders_sales_record on public.website_orders;
create trigger website_orders_sales_record after insert or update of status on public.website_orders for each row execute function public.keep_sales_record();

-- Orders that are delivered already.
insert into public.sales_records (order_number, ordered_at, delivered_at, items, total)
select order_number, created_at, updated_at, items, subtotal from public.website_orders where status = 'delivered' and not is_test
on conflict (order_number) do nothing;


notify pgrst, 'reload schema';
commit;

-- ===== 20261229200000_pack_details.sql =====
-- What stands on the pack of a product (maker, distributor, country, expiry date, warnings and own lines).
-- Safe to run more than once. It only adds an empty column and changes no product.
begin;
alter table public.catalog_products add column if not exists details jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
commit;

-- ===== 20261230100000_website_numbers.sql =====
-- Numbers for the super admin: how many people visit the website, what they look at, and what happened to every order.
-- Nothing here says who somebody is: no name, phone number, address, email of a customer or IP address.
-- Safe to run more than once. It changes no order.
begin;

-- Counters for each day: kind 'page' (name = address), 'visitor', 'from', 'device', 'cart' (name = product), 'checkout', 'chat'.
create table if not exists public.site_stats (
  day date not null,
  kind text not null check (char_length(kind) <= 20),
  name text not null default '' check (char_length(name) <= 200),
  count integer not null default 0,
  primary key (day, kind, name)
);
alter table public.site_stats enable row level security;
revoke all on public.site_stats from anon, authenticated;
grant select, insert, update, delete on public.site_stats to service_role;

-- Adds to the counters. A day never holds more than 3000 different names, so nobody can fill the database.
create or replace function public.site_stats_add(p_day date, p_rows jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.site_stats as s (day, kind, name, count)
  select p_day, r.k, coalesce(r.n, ''), sum(least(greatest(r.c, 0), 50))
  from jsonb_to_recordset(p_rows) as r(k text, n text, c integer)
  where exists (select 1 from public.site_stats o where o.day = p_day and o.kind = r.k and o.name = coalesce(r.n, ''))
     or (select count(*) from public.site_stats o where o.day = p_day) < 3000
  group by r.k, coalesce(r.n, '')
  order by r.k, coalesce(r.n, '')
  on conflict (day, kind, name) do update set count = s.count + excluded.count;
  if random() < 0.01 then delete from public.site_stats where day < p_day - 400; end if;
end $$;
revoke all on function public.site_stats_add(date, jsonb) from public, anon, authenticated;
grant execute on function public.site_stats_add(date, jsonb) to service_role;

-- p_before is the first day of the time before, to compare. The lists are only about p_from until today.
create or replace function public.site_stats_report(p_before date, p_from date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views, 'visitors', d.visitors, 'checkouts', d.checkouts, 'chats', d.chats, 'carts', d.carts) order by d.day) from (
      select day, sum(count) filter (where kind = 'page') as views, sum(count) filter (where kind = 'visitor') as visitors, sum(count) filter (where kind = 'checkout') as checkouts,
        sum(count) filter (where kind = 'chat') as chats, sum(count) filter (where kind = 'cart') as carts
      from public.site_stats where day >= p_before group by day) d), '[]'::jsonb),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'name', l.name, 'count', l.total) order by l.total desc, l.name) from (
      select g.kind, g.name, g.total, row_number() over (partition by g.kind, g.name like '/products/%' order by g.total desc, g.name) as place from (
        select kind, name, sum(count) as total from public.site_stats where day >= p_from and kind in ('page', 'from', 'device', 'cart') group by kind, name) g) l
      where l.place <= 10), '[]'::jsonb));
$$;
revoke all on function public.site_stats_report(date, date) from public, anon, authenticated;
grant execute on function public.site_stats_report(date, date) to service_role;

-- One line for every order. It stays when the order is deleted forever, and says when that happened.
create table if not exists public.order_log (
  order_number text primary key,
  ordered_at timestamptz not null,
  status text not null,
  channel text not null default 'website',
  items jsonb not null default '[]'::jsonb,
  total numeric(12,2) not null default 0,
  delivery_charge numeric(12,2),
  erased_at timestamptz,
  removed_by text
);
create index if not exists order_log_ordered_idx on public.order_log (ordered_at desc);
alter table public.order_log enable row level security;
revoke all on public.order_log from anon, authenticated;
grant select, insert, update, delete on public.order_log to service_role;

create or replace function public.keep_order_log() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  o public.website_orders;
begin
  if tg_op = 'DELETE' then o := old; else o := new; end if;
  if o.is_test then return null; end if;
  insert into public.order_log as l (order_number, ordered_at, status, channel, items, total, delivery_charge, erased_at, removed_by)
  values (o.order_number, o.created_at, o.status,
    coalesce((select h.entry->>'status' from jsonb_array_elements(coalesce(o.status_history, '[]'::jsonb)) with ordinality as h(entry, place) where h.entry->>'status' in ('whatsapp', 'website') order by h.place desc limit 1), 'website'),
    o.items, o.subtotal, o.delivery_charge, case when tg_op = 'DELETE' then now() end, o.deleted_by)
  on conflict (order_number) do update set status = excluded.status, channel = excluded.channel, items = excluded.items, total = excluded.total,
    delivery_charge = excluded.delivery_charge, erased_at = excluded.erased_at, removed_by = excluded.removed_by;
  return null;
exception when others then
  return null; -- An order must never fail because of this list.
end $$;
revoke all on function public.keep_order_log() from public, anon, authenticated;
grant execute on function public.keep_order_log() to service_role;
drop trigger if exists website_orders_log on public.website_orders;
create trigger website_orders_log after insert or update or delete on public.website_orders for each row execute function public.keep_order_log();

-- Orders that are there already, and delivered orders that were erased before this list existed.
insert into public.order_log (order_number, ordered_at, status, channel, items, total, delivery_charge, removed_by)
select order_number, created_at, status,
  coalesce((select h.entry->>'status' from jsonb_array_elements(coalesce(status_history, '[]'::jsonb)) with ordinality as h(entry, place) where h.entry->>'status' in ('whatsapp', 'website') order by h.place desc limit 1), 'website'),
  items, subtotal, delivery_charge, deleted_by
from public.website_orders where not is_test on conflict (order_number) do nothing;
insert into public.order_log (order_number, ordered_at, status, items, total, delivery_charge, erased_at)
select s.order_number, s.ordered_at, 'delivered', s.items, s.total, s.delivery_charge, s.delivered_at
from public.sales_records s where not exists (select 1 from public.website_orders o where o.order_number = s.order_number) on conflict (order_number) do nothing;

notify pgrst, 'reload schema';
commit;

-- ===== 20261231000000_chats.sql =====
-- Chats with customers from WhatsApp, Facebook and Instagram, so that the team answers all of them in one place.
-- Only the website's server can read them. Safe to run more than once. It changes no order.
begin;
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp', 'facebook', 'instagram')),
  contact_id text not null check (char_length(contact_id) between 1 and 160), -- the number or name tag that the platform uses for this person
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  contact_phone text not null default '' check (contact_phone = '' or contact_phone ~ '^[0-9]{6,15}$'),
  status text not null default 'open' check (status in ('open', 'done')),
  assigned_to uuid, -- the login of the team member who answers
  assigned_name text not null default '' check (char_length(assigned_name) <= 80),
  order_number text not null default '' check (char_length(order_number) <= 40), -- the newest order that the team made from this chat
  last_text text not null default '' check (char_length(last_text) <= 200),
  last_from text not null default 'customer' check (last_from in ('customer', 'team')),
  last_message_at timestamptz not null default 'epoch',
  last_customer_at timestamptz not null default 'epoch', -- the platforms allow an answer only for some hours after this
  seen_at timestamptz not null default 'epoch',
  created_at timestamptz not null default now(),
  unique (channel, contact_id)
);
create index if not exists chats_newest_idx on public.chats (status, last_message_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender text not null check (sender in ('customer', 'team', 'note')), -- note: only the team sees it
  external_id text unique, -- the number the platform gave the message: the same message is never saved twice
  kind text not null default 'text' check (kind in ('text', 'image', 'audio', 'video', 'file', 'deleted', 'other', 'order')),
  body text not null default '' check (char_length(body) <= 8000),
  media jsonb, -- where the photo is at the platform; the photo itself is not kept here
  sent_by text not null default '' check (char_length(sent_by) <= 80),
  status text not null default '' check (status in ('', 'sending', 'sent', 'delivered', 'read', 'failed')),
  error text not null default '' check (char_length(error) <= 300),
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_chat_idx on public.chat_messages (chat_id, sent_at desc);

alter table public.chats enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chats, public.chat_messages from anon, authenticated;
grant select, insert, update, delete on public.chats, public.chat_messages to service_role;
notify pgrst, 'reload schema';
commit;

-- Two more steps for every order (entered in Medipro, entered in Nepal Can Move) and the number of the parcel. Safe to run again.
begin;
alter table public.website_orders drop constraint if exists website_orders_status_check;
alter table public.website_orders add constraint website_orders_status_check check (status in ('received', 'accepted', 'medipro', 'courier', 'packed', 'out_for_delivery', 'delivered', 'cancelled'));
-- The number at Nepal Can Move. "sending" while the website sends it, "check" when nobody knows if it arrived.
alter table public.website_orders add column if not exists courier_id text check (courier_id is null or courier_id ~ '^([0-9]{1,12}|sending|check)$');
alter table public.website_orders add column if not exists courier_status text not null default '' check (char_length(courier_status) <= 60);
create unique index if not exists website_orders_courier_idx on public.website_orders (courier_id) where courier_id not in ('sending', 'check');
notify pgrst, 'reload schema';
commit;
