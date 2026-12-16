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
