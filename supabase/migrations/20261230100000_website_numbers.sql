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
