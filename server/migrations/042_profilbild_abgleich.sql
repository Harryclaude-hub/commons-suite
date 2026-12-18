

create table if not exists public.commons_profilbild_abgleich (
  commons_user     uuid not null,
  program         text not null,
  an              boolean not null default false,
  geaendert_am    timestamptz not null default now(),
  abgeholt_am     timestamptz,
  abgeholt_stand  text,
  primary key (commons_user, program)
);

alter table public.commons_profilbild_abgleich drop constraint if exists commons_profilbild_abgleich_user_fkey;
alter table public.commons_profilbild_abgleich
  add constraint commons_profilbild_abgleich_user_fkey
  foreign key (commons_user) references public.commons_profiles(id) on delete cascade;
alter table public.commons_profilbild_abgleich drop constraint if exists commons_profilbild_abgleich_program_fkey;
alter table public.commons_profilbild_abgleich
  add constraint commons_profilbild_abgleich_program_fkey
  foreign key (program) references public.commons_programs(id) on delete cascade;

alter table public.commons_profilbild_abgleich drop constraint if exists commons_profilbild_abgleich_stand_form;
alter table public.commons_profilbild_abgleich
  add constraint commons_profilbild_abgleich_stand_form
  check (abgeholt_stand is null or abgeholt_stand ~ '^([0-9a-f]{16}|leer)$');
alter table public.commons_profilbild_abgleich drop constraint if exists commons_profilbild_abgleich_abgeholt_ganz;
alter table public.commons_profilbild_abgleich
  add constraint commons_profilbild_abgleich_abgeholt_ganz
  check ((abgeholt_am is null) = (abgeholt_stand is null));

create index if not exists commons_profilbild_abgleich_programm
  on public.commons_profilbild_abgleich (program, abgeholt_am);

alter table public.commons_profilbild_abgleich enable row level security;

revoke all on table public.commons_profilbild_abgleich from anon, authenticated;

create table if not exists public.commons_einstellungen (
  commons_user  uuid primary key,
  daten        jsonb not null default '{}'::jsonb,
  staende      jsonb not null default '{}'::jsonb,
  stand        timestamptz not null default now()
);

alter table public.commons_einstellungen drop constraint if exists commons_einstellungen_user_fkey;
alter table public.commons_einstellungen
  add constraint commons_einstellungen_user_fkey
  foreign key (commons_user) references public.commons_profiles(id) on delete cascade;

alter table public.commons_einstellungen drop constraint if exists commons_einstellungen_daten_form;
alter table public.commons_einstellungen
  add constraint commons_einstellungen_daten_form
  check (jsonb_typeof(daten) = 'object' and length(daten::text) <= 24000);
alter table public.commons_einstellungen drop constraint if exists commons_einstellungen_staende_form;
alter table public.commons_einstellungen
  add constraint commons_einstellungen_staende_form
  check (jsonb_typeof(staende) = 'object' and length(staende::text) <= 1000);

alter table public.commons_einstellungen enable row level security;
revoke all on table public.commons_einstellungen from anon, authenticated;

