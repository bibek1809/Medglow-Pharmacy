-- MedGlow: health camps and their bookings.
-- Idempotent: safe to run more than once (Supabase -> SQL Editor -> paste -> Run).
begin;

create table if not exists public.camps (
  id text primary key,
  camp_date date,
  camp_time text not null default '' check (char_length(camp_time) <= 80),
  place text not null default '' check (char_length(place) <= 200),
  is_open boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.camps (id) values ('blood-test'), ('skin'), ('dental') on conflict (id) do nothing;

create table if not exists public.camp_bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique,
  camp_id text not null references public.camps (id),
  camp_date date,
  user_id uuid references auth.users (id) on delete set null,
  email text not null default '' check (char_length(email) <= 320),
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^[0-9]{10,15}$'),
  age integer not null check (age between 0 and 120),
  address text not null check (char_length(address) between 2 and 200),
  preferred_time text not null default '' check (char_length(preferred_time) <= 40),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'new' check (status in ('new', 'confirmed', 'attended', 'missed', 'cancelled')),
  handled_by_phone text,
  handled_by_name text,
  alert_status text not null default 'pending' check (alert_status in ('pending', 'sent', 'partial', 'failed', 'not_configured')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists camp_bookings_created_idx on public.camp_bookings (created_at desc);
create index if not exists camp_bookings_user_idx on public.camp_bookings (user_id);
-- The same person cannot be booked twice for the same camp by one account.
create unique index if not exists camp_bookings_once_idx on public.camp_bookings (user_id, camp_id, lower(full_name)) where status in ('new', 'confirmed');

-- Only the website server can read or change these tables. It checks the login first.
alter table public.camps enable row level security;
alter table public.camp_bookings enable row level security;
revoke all on public.camps from anon, authenticated;
revoke all on public.camp_bookings from anon, authenticated;
grant select, insert, update, delete on public.camps to service_role;
grant select, insert, update, delete on public.camp_bookings to service_role;

notify pgrst, 'reload schema';
commit;
