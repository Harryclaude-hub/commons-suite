

create table if not exists public.commons_projekte (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  beschreibung  text not null default '' check (char_length(beschreibung) <= 2000),
  inhaber       uuid not null references public.commons_profiles(id) on delete cascade,
  erstellt_am   timestamptz not null default now(),
  geloescht_am  timestamptz
);

create table if not exists public.commons_projekt_mitglieder (
  projekt         uuid not null references public.commons_projekte(id) on delete cascade,
  person          uuid not null references public.commons_profiles(id) on delete cascade,
  rolle           text not null check (rolle in ('inhaber', 'chef', 'mitarbeiter')),
  stand           text not null check (stand in ('eingeladen', 'dabei', 'abgelehnt', 'ausgetreten')),
  eingeladen_von  uuid references public.commons_profiles(id) on delete set null,
  eingeladen_am   timestamptz not null default now(),
  antwort_am      timestamptz,
  primary key (projekt, person)
);

create table if not exists public.commons_aufgaben (
  id            uuid primary key default gen_random_uuid(),
  projekt       uuid not null references public.commons_projekte(id) on delete cascade,
  von           uuid references public.commons_profiles(id) on delete set null,
  titel         text not null check (char_length(titel) between 1 and 200),
  beschreibung  text not null default '' check (char_length(beschreibung) <= 4000),
  frist         timestamptz not null,
  buendel       uuid,
  buendel_name  text check (buendel_name is null or char_length(buendel_name) <= 80),
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),
  geloescht_am  timestamptz
);

create table if not exists public.commons_aufgaben_punkte (
  id       uuid primary key default gen_random_uuid(),
  aufgabe  uuid not null references public.commons_aufgaben(id) on delete cascade,
  text     text not null check (char_length(text) between 1 and 300),
  reihe    smallint not null default 0
);

create table if not exists public.commons_aufgaben_zuteilung (
  id                 uuid primary key default gen_random_uuid(),
  aufgabe            uuid not null references public.commons_aufgaben(id) on delete cascade,
  person             uuid not null references public.commons_profiles(id) on delete cascade,
  frist              timestamptz not null,
  stand              text not null default 'offen' check (stand in ('offen', 'erledigt')),
  erledigt_am        timestamptz,
  notiz              text not null default '' check (char_length(notiz) <= 2000),
  punkte_erledigt    uuid[] not null default '{}',
  verschoben_anzahl  integer not null default 0,
  erinnert_am        timestamptz,
  geaendert_am       timestamptz not null default now(),
  unique (aufgabe, person)
);

create table if not exists public.commons_aufgaben_anhaenge (
  id           uuid primary key default gen_random_uuid(),
  aufgabe      uuid not null references public.commons_aufgaben(id) on delete cascade,
  art          text not null check (art in ('foto', 'ton')),
  typ          text not null check (typ ~ '^(image/(jpeg|png|webp)|audio/(webm|mp4|ogg|mpeg|aac)(;codecs=[a-z0-9.]+)?)$'),
  daten        text not null check (char_length(daten) <= 1450000),
  dauer        integer check (dauer is null or (dauer >= 0 and dauer <= 3600)),
  erstellt_am  timestamptz not null default now()
);

create index if not exists commons_projekte_inhaber_idx on public.commons_projekte (inhaber);
create index if not exists commons_projekt_mitglieder_person_idx on public.commons_projekt_mitglieder (person, stand);
create index if not exists commons_projekt_mitglieder_eingeladen_von_idx on public.commons_projekt_mitglieder (eingeladen_von);
create index if not exists commons_aufgaben_projekt_idx on public.commons_aufgaben (projekt);
create index if not exists commons_aufgaben_von_idx on public.commons_aufgaben (von);
create index if not exists commons_aufgaben_punkte_aufgabe_idx on public.commons_aufgaben_punkte (aufgabe);
create index if not exists commons_aufgaben_zuteilung_person_idx on public.commons_aufgaben_zuteilung (person, stand, frist);
create index if not exists commons_aufgaben_zuteilung_offen_idx on public.commons_aufgaben_zuteilung (frist) where stand = 'offen' and erinnert_am is null;
create index if not exists commons_aufgaben_anhaenge_aufgabe_idx on public.commons_aufgaben_anhaenge (aufgabe);

alter table public.commons_projekte enable row level security;
alter table public.commons_projekt_mitglieder enable row level security;
alter table public.commons_aufgaben enable row level security;
alter table public.commons_aufgaben_punkte enable row level security;
alter table public.commons_aufgaben_zuteilung enable row level security;
alter table public.commons_aufgaben_anhaenge enable row level security;
revoke all on public.commons_projekte from anon, authenticated;
revoke all on public.commons_projekt_mitglieder from anon, authenticated;
revoke all on public.commons_aufgaben from anon, authenticated;
revoke all on public.commons_aufgaben_punkte from anon, authenticated;
revoke all on public.commons_aufgaben_zuteilung from anon, authenticated;
revoke all on public.commons_aufgaben_anhaenge from anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

insert into public.commons_secrets (key, value)
values ('projekte_takt', jsonb_build_object('k', encode(extensions.gen_random_bytes(32), 'hex')))
on conflict (key) do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'commons-projekte-takt';
select cron.schedule(
  'commons-projekte-takt',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://demo-project.supabase.co/functions/v1/commons-projekte',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-commons-takt', (select value->>'k' from public.commons_secrets where key = 'projekte_takt')
    ),
    body := '{"aktion":"takt"}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);
