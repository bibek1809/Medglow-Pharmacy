-- MedGlow: the staff database at Neon (neon-violet-island). lib/staff-db.ts reads and changes it.
-- Idempotent: safe to run more than once (Vercel -> Storage -> neon-violet-island -> Query, "Read-only" off).
begin;

create table if not exists public.staff_settings (
  id smallint primary key default 1 check (id = 1),
  hours_per_day numeric(4, 2) not null default 8 check (hours_per_day between 1 and 16),
  annual_leave numeric(4, 1) not null default 18 check (annual_leave between 0 and 365),
  sick_leave numeric(4, 1) not null default 12 check (sick_leave between 0 and 365),
  -- Internet addresses of the shop Wi-Fi: [{"address", "saved_at", "saved_by"}]
  shop_networks jsonb not null default '[]'::jsonb check (jsonb_typeof(shop_networks) = 'array' and pg_column_size(shop_networks) < 8000),
  updated_at timestamptz not null default now()
);
insert into public.staff_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.staff_holidays (
  day date primary key,
  name text not null check (char_length(name) between 1 and 80)
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique, -- the Google sign-in in Supabase
  -- (no link in the database, because the sign-in is in the other one)
  email text not null check (char_length(email) <= 254 and email = lower(email)),
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null default '' check (phone = '' or phone ~ '^[0-9]{10,15}$'),
  address text not null default '' check (char_length(address) <= 200),
  emergency_contact text not null default '' check (char_length(emergency_contact) <= 120),
  job_title text not null default '' check (char_length(job_title) <= 80),
  level text not null default 'associate' check (level in ('head', 'senior', 'associate')),
  joined_on date not null,
  tracked_from date not null, -- days before this are never counted as absent
  weekly_off smallint check (weekly_off between 0 and 6), -- usual day off: 0 = Sunday, 6 = Saturday, empty = no weekly day off. The schedule can choose another day.
  annual_leave numeric(4, 1) not null default 18 check (annual_leave between 0 and 365),
  sick_leave numeric(4, 1) not null default 12 check (sick_leave between 0 and 365),
  is_active boolean not null default true,
  -- Somebody new can be on probation. The schedule never leaves them alone in a shift.
  on_probation boolean not null default false,
  -- Part-time employees have their own hours in the schedule.
  part_time boolean not null default false,
  -- One for each day from Sunday, with hours or "off". At most 6 working days.
  part_hours text not null default 'off,14:00-16:00,14:00-16:00,14:00-16:00,14:00-16:00,14:00-16:00,10:00-18:00' check (part_hours ~ '^((off|[0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2})(,|$)){7}$'),
  -- false: a full-time person who works every day of the week, as the super admin chose.
  weekly_rest boolean not null default true,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.employees add column if not exists part_hours text not null default 'off,14:00-16:00,14:00-16:00,14:00-16:00,14:00-16:00,14:00-16:00,10:00-18:00' check (part_hours ~ '^((off|[0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2})(,|$)){7}$');
alter table public.employees add column if not exists weekly_rest boolean not null default true;
create unique index if not exists employees_email_idx on public.employees (email);

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  work_date date not null,
  check_in timestamptz not null,
  check_out timestamptz,
  in_at_shop boolean not null default false,
  out_at_shop boolean,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  decided_by text not null default '',
  note text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now(),
  unique (employee_id, work_date),
  check (check_out is null or check_out >= check_in)
);
create index if not exists staff_attendance_date_idx on public.staff_attendance (work_date);
create index if not exists staff_attendance_waiting_idx on public.staff_attendance (status) where status = 'waiting';

create table if not exists public.staff_leave (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete restrict,
  kind text not null constraint staff_leave_kind_check check (kind in ('annual', 'sick', 'unpaid', 'collected')), -- collected: days off that were worked before
  half text not null default '' check (half in ('', 'first', 'second')),
  start_date date not null,
  end_date date not null,
  days numeric(4, 1) not null check (days > 0 and days <= 120),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected', 'cancelled')),
  decided_by text not null default '',
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (half = '' or start_date = end_date)
);
alter table public.staff_leave drop constraint if exists staff_leave_kind_check;
alter table public.staff_leave add constraint staff_leave_kind_check check (kind in ('annual', 'sick', 'unpaid', 'collected'));
create index if not exists staff_leave_employee_idx on public.staff_leave (employee_id, start_date desc);
-- A double tap cannot save the same request twice.
create unique index if not exists staff_leave_once_idx on public.staff_leave (employee_id, start_date, half) where status in ('waiting', 'approved');

-- What a person wishes for one week. It is used when the schedule is made.
create table if not exists public.staff_wishes (
  employee_id uuid not null references public.employees (id) on delete cascade,
  week_start date not null check (extract(dow from week_start) = 0),
  day_off smallint check (day_off between 0 and 6),
  shifts text not null default 'AAAAAAA' constraint staff_wishes_shifts_check check (shifts ~ '^[AMDE]{7}$'), -- Sunday to Saturday: A = any, M = morning, D = day, E = evening
  note text not null default '' check (char_length(note) <= 200),
  written_by text not null default '', -- who wrote a wish for somebody else
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (employee_id, week_start)
);

alter table public.staff_wishes drop constraint if exists staff_wishes_shifts_check;
alter table public.staff_wishes add constraint staff_wishes_shifts_check check (shifts ~ '^[AMDE]{7}$');

-- Collected days: a weekly day off that somebody worked is saved here, and used days are taken away. It stays when old schedules are deleted.
-- source: "week:2027-01-03" (+1), "leave:<id>" (minus the used days) or "hand" (written by the super admin)
create table if not exists public.staff_saved_days (
  employee_id uuid not null references public.employees (id) on delete cascade,
  source text not null check (char_length(source) between 1 and 60),
  days numeric(5, 1) not null check (days between -400 and 400),
  created_at timestamptz not null default now(),
  primary key (employee_id, source)
);

-- One row for each week, so a schedule is always saved as a whole. plan: {"<employee id>": ["morning", "off", ... 7 days]}
create table if not exists public.staff_schedules (
  week_start date primary key check (extract(dow from week_start) = 0),
  plan jsonb not null check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 60000),
  automatic boolean not null default false,
  made_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Keeps the staff records small. The website calls this once a day with the first day of last month (Nepali calendar),
-- so last month, this month and next month stay. Everything older is deleted forever: check-ins, leave, wishes, schedules and holidays.
-- It never touches the staff list, orders, customers, products or sales reports, and never deletes the last 28 days.
create or replace function public.staff_clean_old(p_before date) returns integer
language plpgsql security invoker set search_path = '' as $$
declare limit_day date := least(p_before, current_date - 28); total integer := 0; n integer;
begin
  if p_before is null then raise exception 'a day is needed'; end if;
  delete from public.staff_attendance where work_date < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_leave where end_date < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_wishes where week_start + 6 < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_schedules where week_start + 6 < limit_day; get diagnostics n = row_count; total := total + n;
  delete from public.staff_holidays where day < limit_day; get diagnostics n = row_count; total := total + n;
  return total;
end $$;

-- Only the website server signs in to this database, with the owner's login. Nobody else gets access.
revoke all on all tables in schema public from public;
revoke all on function public.staff_clean_old(date) from public;

commit;
