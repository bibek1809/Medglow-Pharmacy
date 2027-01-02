-- What a customer has paid for an order, and where an order of the team came from. Safe to run again.
begin;
-- payments: [{"amount", "method", "at", "by", "name"}]. payment_state is written together with it, so that orders can be searched by it.
alter table public.website_orders add column if not exists payments jsonb not null default '[]'::jsonb check (jsonb_typeof(payments) = 'array' and pg_column_size(payments) < 8000);
alter table public.website_orders add column if not exists payment_state text not null default 'due' check (payment_state in ('due', 'part', 'paid'));
alter table public.website_orders add column if not exists source text not null default 'website' check (source in ('website', 'facebook', 'instagram', 'tiktok', 'whatsapp', 'phone', 'shop'));
notify pgrst, 'reload schema';
commit;
