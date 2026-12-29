-- A small sales record that stays after a delivered order is erased: order number, dates, products and total.
-- It never holds a name, phone number, address or note. Safe to run more than once. It changes no order.
begin;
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
