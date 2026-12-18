
create table if not exists public.commons_tickets (
  jti text primary key,
  program text not null,
  user_id uuid,
  used_at timestamptz not null default now()
);
create index if not exists commons_tickets_zeit_idx on public.commons_tickets (used_at);

alter table public.commons_tickets enable row level security;
alter table public.commons_programs
  add column if not exists koppelbar boolean not null default true;

update public.commons_programs set koppelbar = false where id = 'receipt-capture';
