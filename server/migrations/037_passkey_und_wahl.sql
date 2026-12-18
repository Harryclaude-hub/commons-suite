

create table if not exists public.commons_passkey (
  credential_id text primary key,
  commons_user   uuid not null,
  alg           integer not null,
  schluessel    jsonb not null,
  sign_count    bigint not null default 0,
  name          text,
  transports    text[],
  erstellt_am   timestamptz not null default now(),
  zuletzt_am    timestamptz,
  letzte_zeit   bigint not null default 0
);
alter table public.commons_passkey drop constraint if exists commons_passkey_commons_user_fkey;
alter table public.commons_passkey
  add constraint commons_passkey_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);

alter table public.commons_passkey drop constraint if exists commons_passkey_kennung_form;
alter table public.commons_passkey
  add constraint commons_passkey_kennung_form
  check (credential_id ~ '^[A-Za-z0-9_-]+$' and length(credential_id) between 22 and 1024);

alter table public.commons_passkey drop constraint if exists commons_passkey_alg_form;
alter table public.commons_passkey
  add constraint commons_passkey_alg_form
  check ((alg = -7 and schluessel->>'kty' = 'EC') or (alg = -257 and schluessel->>'kty' = 'RSA'));
alter table public.commons_passkey drop constraint if exists commons_passkey_zaehler_form;
alter table public.commons_passkey
  add constraint commons_passkey_zaehler_form
  check (sign_count >= 0 and sign_count <= 4294967295 and letzte_zeit >= 0);
alter table public.commons_passkey drop constraint if exists commons_passkey_name_laenge;
alter table public.commons_passkey
  add constraint commons_passkey_name_laenge check (name is null or length(name) <= 80);
alter table public.commons_passkey drop constraint if exists commons_passkey_transports_laenge;
alter table public.commons_passkey
  add constraint commons_passkey_transports_laenge check (transports is null or cardinality(transports) <= 6);

create index if not exists commons_passkey_konto on public.commons_passkey (commons_user);

alter table public.commons_passkey enable row level security;

revoke all on table public.commons_passkey from anon, authenticated;

create table if not exists public.commons_zweitfaktor_wahl (
  commons_user  uuid primary key,
  reserve      boolean not null default false,
  geaendert_am timestamptz not null default now()
);
alter table public.commons_zweitfaktor_wahl drop constraint if exists commons_zweitfaktor_wahl_commons_user_fkey;
alter table public.commons_zweitfaktor_wahl
  add constraint commons_zweitfaktor_wahl_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);
alter table public.commons_zweitfaktor_wahl enable row level security;

revoke all on table public.commons_zweitfaktor_wahl from anon, authenticated;

create table if not exists public.commons_admin_hilfe (
  id             uuid primary key default gen_random_uuid(),
  ziel           uuid not null,
  admin          uuid,
  art            text not null,
  code_hash      text,
  erstellt_am    timestamptz not null default now(),
  wirksam_ab     timestamptz not null,
  status         text not null default 'wartet',
  entschieden_am timestamptz
);
alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_ziel_fkey;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_ziel_fkey
  foreign key (ziel) references public.commons_profiles(id);
alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_admin_fkey;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_admin_fkey
  foreign key (admin) references public.commons_profiles(id) on delete set null;
alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_art_form;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_art_form check (art in ('code_neu', 'zweifaktor_zurueck'));
alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_status_form;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_status_form check (status in ('wartet', 'ausgefuehrt', 'abgelehnt', 'abgebrochen'));

alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_code_form;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_code_form
  check ((art = 'code_neu' or code_hash is null)
         and (art <> 'code_neu' or status <> 'wartet' or code_hash is not null));

alter table public.commons_admin_hilfe drop constraint if exists commons_admin_hilfe_zeit_form;
alter table public.commons_admin_hilfe
  add constraint commons_admin_hilfe_zeit_form
  check (wirksam_ab >= erstellt_am and ((status = 'wartet') = (entschieden_am is null)));

create index if not exists commons_admin_hilfe_ziel_status on public.commons_admin_hilfe (ziel, status);
create unique index if not exists commons_admin_hilfe_eine_wartende
  on public.commons_admin_hilfe (ziel, art) where status = 'wartet';

create index if not exists commons_admin_hilfe_code
  on public.commons_admin_hilfe (code_hash) where status = 'wartet';

alter table public.commons_admin_hilfe enable row level security;

revoke all on table public.commons_admin_hilfe from anon, authenticated;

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
  delete from public.commons_passkey where commons_user = old.id;
  delete from public.commons_zweitfaktor_wahl where commons_user = old.id;
  delete from public.commons_admin_hilfe where ziel = old.id;
  return old;
end $$;

revoke all on function public.commons_profil_weg_zweitfaktor() from public, anon, authenticated;

drop trigger if exists commons_profil_weg_zweitfaktor on public.commons_profiles;
create trigger commons_profil_weg_zweitfaktor
  before delete on public.commons_profiles
  for each row execute function public.commons_profil_weg_zweitfaktor();

