

create table if not exists public.commons_stempel_regeln (
  projekt       uuid primary key references public.commons_projekte(id) on delete cascade,
  frueh         boolean not null default false,
  abend         boolean not null default false,
  woche         boolean not null default false,
  frueh_um      smallint not null default 8 check (frueh_um between 5 and 12),
  abend_um      smallint not null default 18 check (abend_um between 14 and 23),
  woche_tag     smallint not null default 5 check (woche_tag between 1 and 7),
  geaendert_von uuid references public.commons_profiles(id) on delete set null,
  geaendert_am  timestamptz not null default now()
);
create index if not exists commons_stempel_regeln_geaendert_von_idx on public.commons_stempel_regeln (geaendert_von);

create table if not exists public.commons_stempel_erinnert (
  projekt  uuid not null references public.commons_projekte(id) on delete cascade,
  person   uuid not null references public.commons_profiles(id) on delete cascade,
  art      text not null check (art in ('frueh', 'abend', 'woche')),
  tag      date not null,
  am       timestamptz not null default now(),
  primary key (projekt, person, art, tag)
);
create index if not exists commons_stempel_erinnert_person_idx on public.commons_stempel_erinnert (person);

alter table public.commons_stempel_berichte add column if not exists art text not null default 'tag';
alter table public.commons_stempel_berichte add column if not exists anhang text;
alter table public.commons_stempel_berichte add column if not exists anhang_typ text;
alter table public.commons_stempel_berichte add column if not exists anhang_name text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_stempel_berichte_art_ok' and conrelid = 'public.commons_stempel_berichte'::regclass) then
    alter table public.commons_stempel_berichte add constraint commons_stempel_berichte_art_ok check (art in ('tag', 'frueh', 'abend', 'woche'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commons_stempel_berichte_anhang_ok' and conrelid = 'public.commons_stempel_berichte'::regclass) then
    alter table public.commons_stempel_berichte add constraint commons_stempel_berichte_anhang_ok check (
      (anhang is null and anhang_typ is null and anhang_name is null) or
      (anhang is not null and anhang_typ is not null and anhang_typ in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
        and char_length(anhang) <= 2800000 and anhang ~ '^[A-Za-z0-9+/]+={0,2}$'
        and char_length(coalesce(anhang_name, '')) <= 120));
  end if;
  
  if exists (select 1 from pg_constraint where conname = 'commons_stempel_berichte_einmal' and conrelid = 'public.commons_stempel_berichte'::regclass) then
    alter table public.commons_stempel_berichte drop constraint commons_stempel_berichte_einmal;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commons_stempel_berichte_einmal_art' and conrelid = 'public.commons_stempel_berichte'::regclass) then
    alter table public.commons_stempel_berichte add constraint commons_stempel_berichte_einmal_art unique (projekt, person, tag, art);
  end if;
end $$;

alter table public.commons_stempel_regeln enable row level security;
alter table public.commons_stempel_erinnert enable row level security;
revoke all on table public.commons_stempel_regeln from public, anon, authenticated;
revoke all on table public.commons_stempel_erinnert from public, anon, authenticated;
revoke all on table public.commons_stempel_berichte from public, anon, authenticated;
