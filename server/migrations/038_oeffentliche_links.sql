

create table if not exists public.commons_oeffentlich (
  id           uuid primary key default gen_random_uuid(),
  besitzer     uuid not null,
  program      text not null,
  schluessel   text not null,
  name         text not null default '',
  teile        jsonb not null default '{}'::jsonb,
  erstellt_am  timestamptz not null default now(),
  geaendert_am timestamptz not null default now(),
  geloescht_am timestamptz,
  aufrufe      bigint not null default 0,
  zuletzt_am   timestamptz
);

alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_besitzer_fkey;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_besitzer_fkey
  foreign key (besitzer) references public.commons_profiles(id) on delete cascade;
alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_program_fkey;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_program_fkey
  foreign key (program) references public.commons_programs(id) on delete cascade;

alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_schluessel_form;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_schluessel_form check (schluessel ~ '^[0-9a-f]{48}$');
alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_name_laenge;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_name_laenge check (length(name) <= 60);
alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_teile_form;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_teile_form check (jsonb_typeof(teile) = 'object' and length(teile::text) <= 2000);
alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_aufrufe_form;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_aufrufe_form check (aufrufe >= 0);

create unique index if not exists commons_oeffentlich_schluessel on public.commons_oeffentlich (schluessel);
create index if not exists commons_oeffentlich_konto on public.commons_oeffentlich (besitzer, program);

alter table public.commons_oeffentlich enable row level security;
revoke all on table public.commons_oeffentlich from anon, authenticated;

create or replace function public.commons_oeffentlich_hoechstens_zwei()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.geloescht_am is null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('commons_oeffentlich:' || new.besitzer::text || ':' || new.program, 0));
    if (select count(*) from public.commons_oeffentlich o
        where o.besitzer = new.besitzer and o.program = new.program
          and o.geloescht_am is null and o.id <> new.id) >= 2 then
      raise exception 'commons_oeffentlich: hoechstens zwei aktive Links je Programm'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.commons_oeffentlich_hoechstens_zwei() from public, anon, authenticated;

drop trigger if exists commons_oeffentlich_hoechstens_zwei on public.commons_oeffentlich;
create trigger commons_oeffentlich_hoechstens_zwei
  before insert or update of geloescht_am, besitzer, program on public.commons_oeffentlich
  for each row execute function public.commons_oeffentlich_hoechstens_zwei();
