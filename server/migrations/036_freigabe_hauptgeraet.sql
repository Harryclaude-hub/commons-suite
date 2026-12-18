

create table if not exists public.commons_freigabe_geraet (
  commons_user uuid primary key,
  x           text not null,
  y           text not null,
  name        text,
  seit        timestamptz not null default now(),
  zuletzt_am  timestamptz,
  letzte_zeit bigint not null default 0
);
alter table public.commons_freigabe_geraet drop constraint if exists commons_freigabe_geraet_commons_user_fkey;
alter table public.commons_freigabe_geraet
  add constraint commons_freigabe_geraet_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);
alter table public.commons_freigabe_geraet drop constraint if exists commons_freigabe_geraet_schluessel_form;
alter table public.commons_freigabe_geraet
  add constraint commons_freigabe_geraet_schluessel_form
  check (x ~ '^[A-Za-z0-9_-]{43}$' and y ~ '^[A-Za-z0-9_-]{43}$');
alter table public.commons_freigabe_geraet drop constraint if exists commons_freigabe_geraet_name_laenge;
alter table public.commons_freigabe_geraet
  add constraint commons_freigabe_geraet_name_laenge check (name is null or length(name) <= 80);
alter table public.commons_freigabe_geraet drop constraint if exists commons_freigabe_geraet_zeit_form;
alter table public.commons_freigabe_geraet
  add constraint commons_freigabe_geraet_zeit_form check (letzte_zeit >= 0);
alter table public.commons_freigabe_geraet enable row level security;

revoke all on table public.commons_freigabe_geraet from anon, authenticated;

alter table public.commons_anmeldung_offen
  add column if not exists freigabe_id uuid,
  add column if not exists zahl smallint,
  add column if not exists status text not null default 'offen',
  add column if not exists entschieden_am timestamptz,
  add column if not exists zweck text not null default 'anmeldung',
  add column if not exists sitzung_id uuid;

alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_status_form;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_status_form
  check (status in ('offen', 'wartet', 'zugelassen', 'abgelehnt'));
alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_zweck_form;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_zweck_form
  check (zweck in ('anmeldung', 'bestaetigung'));
alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_zahl_form;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_zahl_form
  check (zahl is null or zahl between 10 and 99);

alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_anfrage_vollstaendig;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_anfrage_vollstaendig
  check (status = 'offen' or (zahl is not null and freigabe_id is not null));

create unique index if not exists commons_anmeldung_offen_freigabe_id
  on public.commons_anmeldung_offen (freigabe_id) where freigabe_id is not null;

create or replace function public.commons_profil_weg_zweitfaktor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.commons_anmeldung_offen where commons_user = old.id;
  delete from public.commons_zweitfaktor_reserve where commons_user = old.id;
  delete from public.commons_zweitfaktor where commons_user = old.id;
  delete from public.commons_freigabe_geraet where commons_user = old.id;
  return old;
end $$;

revoke all on function public.commons_profil_weg_zweitfaktor() from public, anon, authenticated;

drop trigger if exists commons_profil_weg_zweitfaktor on public.commons_profiles;
create trigger commons_profil_weg_zweitfaktor
  before delete on public.commons_profiles
  for each row execute function public.commons_profil_weg_zweitfaktor();

