-- MedGlow: orders that the team moved to "Deleted" in Admin.
-- It only adds two columns and an index. No order is changed or deleted.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

alter table public.website_orders add column if not exists deleted_at timestamptz;
alter table public.website_orders add column if not exists deleted_by text;
create index if not exists website_orders_deleted_idx on public.website_orders (deleted_at);

notify pgrst, 'reload schema';
commit;
