
create table if not exists public.commons_schnelllisten (
  id            uuid primary key default gen_random_uuid(),
  projekt       uuid not null references public.commons_projekte(id) on delete cascade,
  von           uuid references public.commons_profiles(id) on delete set null,
  name          text not null check (char_length(name) between 1 and 80),
  fuer          text not null check (fuer in ('ich', 'alle', 'auswahl')),
  push_am       timestamptz,
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now()
);
create table if not exists public.commons_schnellliste_leute (
  liste   uuid not null references public.commons_schnelllisten(id) on delete cascade,
  person  uuid not null references public.commons_profiles(id) on delete cascade,
  primary key (liste, person)
);
create table if not exists public.commons_schnell_punkte (
  id            uuid primary key default gen_random_uuid(),
  liste         uuid not null references public.commons_schnelllisten(id) on delete cascade,
  von           uuid references public.commons_profiles(id) on delete set null,
  text          text not null check (char_length(text) between 1 and 300),
  faellig       timestamptz,
  mit_uhrzeit   boolean not null default false,
  vorlauf_min   integer check (vorlauf_min is null or vorlauf_min in (0, 15, 60, 1440)),
  erinnern_ab   timestamptz,
  erinnert_am   timestamptz,
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),
  check (faellig is not null or (not mit_uhrzeit and vorlauf_min is null and erinnern_ab is null)),
  check (erinnern_ab is null or vorlauf_min is not null)
);
create table if not exists public.commons_schnell_erledigt (
  punkt   uuid not null references public.commons_schnell_punkte(id) on delete cascade,
  person  uuid not null references public.commons_profiles(id) on delete cascade,
  am      timestamptz not null default now(),
  primary key (punkt, person)
);
create index if not exists commons_schnelllisten_projekt_idx on public.commons_schnelllisten (projekt);
create index if not exists commons_schnelllisten_von_idx on public.commons_schnelllisten (von);
create index if not exists commons_schnellliste_leute_person_idx on public.commons_schnellliste_leute (person);
create index if not exists commons_schnell_punkte_liste_idx on public.commons_schnell_punkte (liste);
create index if not exists commons_schnell_punkte_von_idx on public.commons_schnell_punkte (von);
create index if not exists commons_schnell_punkte_erinnern_idx on public.commons_schnell_punkte (erinnern_ab)
  where erinnert_am is null and erinnern_ab is not null;
create index if not exists commons_schnell_erledigt_person_idx on public.commons_schnell_erledigt (person);
alter table public.commons_schnelllisten enable row level security;
alter table public.commons_schnellliste_leute enable row level security;
alter table public.commons_schnell_punkte enable row level security;
alter table public.commons_schnell_erledigt enable row level security;
revoke all on public.commons_schnelllisten from anon, authenticated;
revoke all on public.commons_schnellliste_leute from anon, authenticated;
revoke all on public.commons_schnell_punkte from anon, authenticated;
revoke all on public.commons_schnell_erledigt from anon, authenticated;
