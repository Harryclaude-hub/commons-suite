
create or replace function public.commons_adresse_kern(h text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(lower(coalesce(h, '')), '.', ''), '-', ''), '_', '')
$$;

create unique index if not exists commons_profiles_adresse_einmalig
  on public.commons_profiles (public.commons_adresse_kern(handle));
alter table public.commons_profiles
  drop constraint if exists commons_handle_form;
alter table public.commons_profiles
  add constraint commons_handle_form check (
    handle ~ '^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$' and handle !~ '\.\.'
  );
create table if not exists public.commons_zugang (
  commons_user      uuid not null references public.commons_profiles(id) on delete cascade,
  program          text not null references public.commons_programs(id) on delete cascade,
  freigegeben_am   timestamptz not null default now(),
  freigegeben_von  uuid references public.commons_profiles(id) on delete set null,
  primary key (commons_user, program)
);
alter table public.commons_zugang enable row level security;

create index if not exists commons_zugang_nach_programm
  on public.commons_zugang (program);
insert into public.commons_zugang (commons_user, program)
select p.id, g.id
from public.commons_profiles p, public.commons_programs g
where p.is_admin
on conflict do nothing;
