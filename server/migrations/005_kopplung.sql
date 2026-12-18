

create table if not exists public.commons_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.commons_profiles(id) on delete cascade,
  program text not null,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists commons_links_lookup_idx on public.commons_links (program, code_hash);
create index if not exists commons_links_user_idx on public.commons_links (user_id, created_at desc);

alter table public.commons_links enable row level security;
