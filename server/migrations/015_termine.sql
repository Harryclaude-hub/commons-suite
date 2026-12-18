

create table if not exists public.commons_termine (
  id            uuid primary key default gen_random_uuid(),
  commons_user   uuid not null references public.commons_profiles(id) on delete cascade,

  
  tag           date not null,

  
  zeit          time,

  titel         text not null,
  notiz         text,

  
  erledigt      boolean not null default false,
  erledigt_am   timestamptz,

  
  art           text not null default 'todo',

  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),

  constraint commons_termine_titel_nicht_leer check (length(btrim(titel)) > 0),
  constraint commons_termine_titel_laenge     check (length(titel) <= 200),
  constraint commons_termine_notiz_laenge     check (notiz is null or length(notiz) <= 2000),
  constraint commons_termine_art_bekannt      check (art in ('todo', 'termin', 'frist')),
  
  constraint commons_termine_erledigt_stimmig check (
    (erledigt = false and erledigt_am is null) or
    (erledigt = true  and erledigt_am is not null)
  )
);

create index if not exists commons_termine_nach_tag
  on public.commons_termine (commons_user, tag);

create index if not exists commons_termine_offen
  on public.commons_termine (commons_user, tag)
  where erledigt = false;

alter table public.commons_termine enable row level security;

create or replace function public.commons_termine_geaendert()
returns trigger
language plpgsql
as $$
begin
  new.geaendert_am := now();
  return new;
end;
$$;

drop trigger if exists commons_termine_geaendert_setzen on public.commons_termine;

create trigger commons_termine_geaendert_setzen
  before update on public.commons_termine
  for each row execute function public.commons_termine_geaendert();

