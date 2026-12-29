-- What stands on the pack of a product (maker, distributor, country, expiry date, warnings and own lines).
-- Safe to run more than once. It only adds an empty column and changes no product.
begin;
alter table public.catalog_products add column if not exists details jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
commit;
