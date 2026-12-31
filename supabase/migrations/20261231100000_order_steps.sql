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
