

create table if not exists public.commons_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  handle text not null unique,
  code_hash text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.commons_device_tokens (
  token_hash text primary key,
  user_id uuid not null references public.commons_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists public.commons_mails (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.commons_profiles(id) on delete cascade,
  to_user uuid references public.commons_profiles(id) on delete set null,
  to_addr text,
  subject text not null default '',
  body text not null default '',
  is_draft boolean not null default false,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  del_sender boolean not null default false,
  del_recipient boolean not null default false
);
create index if not exists commons_mails_inbox_idx on public.commons_mails (to_user, created_at desc) where is_draft = false;
create index if not exists commons_mails_outbox_idx on public.commons_mails (from_user, created_at desc);

create table if not exists public.commons_chat_messages (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.commons_profiles(id) on delete cascade,
  to_user uuid not null references public.commons_profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists commons_chat_pair_idx on public.commons_chat_messages (from_user, to_user, created_at desc);
create index if not exists commons_chat_unread_idx on public.commons_chat_messages (to_user) where read_at is null;

create table if not exists public.commons_calls (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.commons_profiles(id) on delete cascade,
  to_user uuid not null references public.commons_profiles(id) on delete cascade,
  status text not null default 'ringing',
  secret text not null default '',
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index if not exists commons_calls_ring_idx on public.commons_calls (to_user, status, created_at desc);

create table if not exists public.commons_push_subs (
  endpoint text primary key,
  user_id uuid not null references public.commons_profiles(id) on delete cascade,
  sub jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists commons_push_user_idx on public.commons_push_subs (user_id);

create table if not exists public.commons_secrets (
  key text primary key,
  value jsonb not null
);

alter table public.commons_profiles enable row level security;
alter table public.commons_device_tokens enable row level security;
alter table public.commons_mails enable row level security;
alter table public.commons_chat_messages enable row level security;
alter table public.commons_calls enable row level security;
alter table public.commons_push_subs enable row level security;
alter table public.commons_secrets enable row level security;
