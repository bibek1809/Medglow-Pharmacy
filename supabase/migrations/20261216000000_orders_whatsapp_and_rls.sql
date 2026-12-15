-- MedGlow: website orders, WhatsApp alert tracking, and row level security.
-- Idempotent: safe to run more than once (Supabase → SQL Editor → paste → Run).
begin;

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
commit;
