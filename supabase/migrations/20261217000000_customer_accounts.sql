-- MedGlow: the saved cart of customers who sign in with Google.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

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
commit;
