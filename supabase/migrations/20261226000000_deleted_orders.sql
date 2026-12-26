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
