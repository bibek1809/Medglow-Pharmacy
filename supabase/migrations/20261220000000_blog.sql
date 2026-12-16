-- MedGlow: blog posts (guides, myths and news), written in Admin -> Blog.
-- Run this in the supabase-amber-jacket project: SQL Editor -> New query -> paste everything -> Run.
-- Idempotent: safe to run more than once. It never deletes data.

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title text not null check (char_length(title) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 300),
  body text not null check (char_length(body) between 1 and 20000),
  category text not null default 'guide' check (category in ('guide', 'myth', 'news')),
  picture text not null default '' check (char_length(picture) <= 1000),
  source_name text not null default '' check (char_length(source_name) <= 160),
  source_url text not null default '' check (char_length(source_url) <= 500),
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists blog_posts_published_idx on public.blog_posts (is_published, published_at desc);

-- Only the website server can read or change this table. It checks the admin login first.
alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from anon, authenticated;
grant select, insert, update, delete on public.blog_posts to service_role;

notify pgrst, 'reload schema';
