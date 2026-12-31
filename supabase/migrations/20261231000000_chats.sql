-- Chats with customers from WhatsApp, Facebook and Instagram, so that the team answers all of them in one place.
-- Only the website's server can read them. Safe to run more than once. It changes no order.
begin;
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp', 'facebook', 'instagram')),
  contact_id text not null check (char_length(contact_id) between 1 and 160), -- the number or name tag that the platform uses for this person
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  contact_phone text not null default '' check (contact_phone = '' or contact_phone ~ '^[0-9]{6,15}$'),
  status text not null default 'open' check (status in ('open', 'done')),
  assigned_to uuid, -- the login of the team member who answers
  assigned_name text not null default '' check (char_length(assigned_name) <= 80),
  order_number text not null default '' check (char_length(order_number) <= 40), -- the newest order that the team made from this chat
  last_text text not null default '' check (char_length(last_text) <= 200),
  last_from text not null default 'customer' check (last_from in ('customer', 'team')),
  last_message_at timestamptz not null default 'epoch',
  last_customer_at timestamptz not null default 'epoch', -- the platforms allow an answer only for some hours after this
  seen_at timestamptz not null default 'epoch',
  created_at timestamptz not null default now(),
  unique (channel, contact_id)
);
create index if not exists chats_newest_idx on public.chats (status, last_message_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  sender text not null check (sender in ('customer', 'team', 'note')), -- note: only the team sees it
  external_id text unique, -- the number the platform gave the message: the same message is never saved twice
  kind text not null default 'text' check (kind in ('text', 'image', 'audio', 'video', 'file', 'deleted', 'other', 'order')),
  body text not null default '' check (char_length(body) <= 8000),
  media jsonb, -- where the photo is at the platform; the photo itself is not kept here
  sent_by text not null default '' check (char_length(sent_by) <= 80),
  status text not null default '' check (status in ('', 'sending', 'sent', 'delivered', 'read', 'failed')),
  error text not null default '' check (char_length(error) <= 300),
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_chat_idx on public.chat_messages (chat_id, sent_at desc);

alter table public.chats enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chats, public.chat_messages from anon, authenticated;
grant select, insert, update, delete on public.chats, public.chat_messages to service_role;
notify pgrst, 'reload schema';
commit;
