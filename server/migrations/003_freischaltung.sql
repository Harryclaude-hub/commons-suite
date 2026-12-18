

alter table public.commons_profiles
  add column if not exists verified boolean not null default false;
update public.commons_profiles set verified = true where is_admin = true;
create table if not exists public.commons_programs (
  id text primary key,
  name text not null,
  url text not null default ''
);

insert into public.commons_programs (id, name) values
  ('receipt-capture', 'Receipt Capture'),
  ('ledger-board', 'Ledger Board'),
  ('immo-check', 'immo-check')
on conflict (id) do nothing;

alter table public.commons_programs enable row level security;
