-- MedGlow: notices, brand logos and messages from the contact form.
-- Run this in the supabase-amber-jacket project: SQL Editor -> New query -> paste everything -> Run.
-- Idempotent: safe to run more than once. It never deletes data.

create table if not exists public.news (
  id uuid primary key default gen_random_uuid(),
  news_title text not null check (char_length(news_title) between 1 and 500),
  headline text check (char_length(headline) <= 1000),
  picture_link text check (char_length(picture_link) <= 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.brand_listing (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  logo_url text not null check (char_length(logo_url) <= 1000),
  type text not null default 'brand' check (type in ('brand', 'listing')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  message text not null,
  product_interest text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- An older inquiries table may miss a column, or ask for an email that the form does not collect.
alter table public.inquiries add column if not exists email text;
alter table public.inquiries add column if not exists phone text;
alter table public.inquiries add column if not exists product_interest text;
alter table public.inquiries add column if not exists status text default 'pending';
alter table public.inquiries add column if not exists created_at timestamptz default now();
alter table public.inquiries add column if not exists updated_at timestamptz default now();
alter table public.inquiries alter column email drop not null;

create index if not exists news_created_idx on public.news (created_at desc);
create index if not exists inquiries_created_idx on public.inquiries (created_at desc);

-- Only the website server can read or change these tables. It checks the admin login first.
alter table public.news enable row level security;
alter table public.brand_listing enable row level security;
alter table public.inquiries enable row level security;
revoke all on public.news from anon, authenticated;
revoke all on public.brand_listing from anon, authenticated;
revoke all on public.inquiries from anon, authenticated;
grant select, insert, update, delete on public.news to service_role;
grant select, insert, update, delete on public.brand_listing to service_role;
grant select, insert, update, delete on public.inquiries to service_role;

notify pgrst, 'reload schema';
