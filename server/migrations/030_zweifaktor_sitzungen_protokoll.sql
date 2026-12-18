

alter table public.commons_device_tokens
  add column if not exists id uuid default gen_random_uuid();
update public.commons_device_tokens set id = gen_random_uuid() where id is null;
alter table public.commons_device_tokens alter column id set default gen_random_uuid();
alter table public.commons_device_tokens alter column id set not null;
create unique index if not exists commons_device_tokens_id_einmalig
  on public.commons_device_tokens (id);

alter table public.commons_device_tokens
  add column if not exists stufe smallint not null default 1;
alter table public.commons_device_tokens drop constraint if exists commons_device_tokens_stufe_form;
alter table public.commons_device_tokens
  add constraint commons_device_tokens_stufe_form check (stufe in (1, 2));

alter table public.commons_device_tokens add column if not exists faktor_am timestamptz;

alter table public.commons_device_tokens add column if not exists laeuft_ab_am timestamptz;
update public.commons_device_tokens
  set laeuft_ab_am = now() + interval '30 days' where laeuft_ab_am is null;
alter table public.commons_device_tokens alter column laeuft_ab_am set default now() + interval '30 days';
alter table public.commons_device_tokens alter column laeuft_ab_am set not null;

alter table public.commons_device_tokens add column if not exists name text;
alter table public.commons_device_tokens add column if not exists ua text;
alter table public.commons_device_tokens add column if not exists ip_kurz text;
alter table public.commons_device_tokens drop constraint if exists commons_device_tokens_felder_kurz;
alter table public.commons_device_tokens
  add constraint commons_device_tokens_felder_kurz check (
    (name is null or length(name) <= 80) and
    (ua is null or length(ua) <= 400) and
    (ip_kurz is null or length(ip_kurz) <= 60)
  );
create index if not exists commons_device_tokens_konto
  on public.commons_device_tokens (user_id);

create table if not exists public.commons_zweitfaktor (
  commons_user     uuid primary key,
  geheim_enc      text,
  geheim_neu_enc  text,
  neu_am          timestamptz,
  aktiv           boolean not null default false,
  letzter_schritt bigint,
  eingerichtet_am timestamptz not null default now(),
  bestaetigt_am   timestamptz,
  zuletzt_am      timestamptz
);
alter table public.commons_zweitfaktor drop constraint if exists commons_zweitfaktor_aktiv_hat_geheimnis;
alter table public.commons_zweitfaktor
  add constraint commons_zweitfaktor_aktiv_hat_geheimnis check (not aktiv or geheim_enc is not null);
alter table public.commons_zweitfaktor drop constraint if exists commons_zweitfaktor_groesse;
alter table public.commons_zweitfaktor
  add constraint commons_zweitfaktor_groesse check (
    (geheim_enc is null or length(geheim_enc) <= 200) and
    (geheim_neu_enc is null or length(geheim_neu_enc) <= 200)
  );
alter table public.commons_zweitfaktor drop constraint if exists commons_zweitfaktor_commons_user_fkey;
alter table public.commons_zweitfaktor
  add constraint commons_zweitfaktor_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);
alter table public.commons_zweitfaktor enable row level security;

create table if not exists public.commons_zweitfaktor_reserve (
  commons_user uuid not null,
  code_hash   text not null,
  erstellt_am timestamptz not null default now(),
  benutzt_am  timestamptz,
  primary key (commons_user, code_hash)
);
alter table public.commons_zweitfaktor_reserve drop constraint if exists commons_zweitfaktor_reserve_commons_user_fkey;
alter table public.commons_zweitfaktor_reserve
  add constraint commons_zweitfaktor_reserve_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);
alter table public.commons_zweitfaktor_reserve enable row level security;

create table if not exists public.commons_anmeldung_offen (
  vorgang_hash text primary key,
  commons_user  uuid not null,
  erstellt_am  timestamptz not null default now(),
  laeuft_ab_am timestamptz not null,
  versuche     integer not null default 0,
  ip_kurz      text,
  ua           text
);
alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_commons_user_fkey;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_commons_user_fkey
  foreign key (commons_user) references public.commons_profiles(id);
alter table public.commons_anmeldung_offen drop constraint if exists commons_anmeldung_offen_versuche;
alter table public.commons_anmeldung_offen
  add constraint commons_anmeldung_offen_versuche check (versuche >= 0);
create index if not exists commons_anmeldung_offen_ablauf
  on public.commons_anmeldung_offen (laeuft_ab_am);
create index if not exists commons_anmeldung_offen_konto
  on public.commons_anmeldung_offen (commons_user);
alter table public.commons_anmeldung_offen enable row level security;

create table if not exists public.commons_protokoll (
  id          bigserial primary key,
  zeit        timestamptz not null default now(),
  commons_user uuid references public.commons_profiles(id) on delete set null,
  aktion      text not null,
  ergebnis    text not null,
  ip_kurz     text,
  ua_kurz     text,
  details     jsonb
);
create index if not exists commons_protokoll_konto_zeit
  on public.commons_protokoll (commons_user, zeit desc);
create index if not exists commons_protokoll_zeit
  on public.commons_protokoll (zeit);
alter table public.commons_protokoll enable row level security;
revoke all on table public.commons_zweitfaktor from anon, authenticated;
revoke all on table public.commons_zweitfaktor_reserve from anon, authenticated;
revoke all on table public.commons_anmeldung_offen from anon, authenticated;
revoke all on table public.commons_protokoll from anon, authenticated;
revoke all on sequence public.commons_protokoll_id_seq from anon, authenticated;

create or replace function public.commons_kein_neuer_admin()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_admin then
    raise exception 'commons: ein neues Konto entsteht nie als Admin';
  end if;
  return new;
end $$;

revoke all on function public.commons_kein_neuer_admin() from public, anon, authenticated;

drop trigger if exists commons_kein_neuer_admin on public.commons_profiles;
create trigger commons_kein_neuer_admin
  before insert on public.commons_profiles
  for each row execute function public.commons_kein_neuer_admin();

create or replace function public.commons_profil_weg_zweitfaktor()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  delete from public.commons_anmeldung_offen where commons_user = old.id;
  delete from public.commons_zweitfaktor_reserve where commons_user = old.id;
  delete from public.commons_zweitfaktor where commons_user = old.id;
  return old;
end $$;

revoke all on function public.commons_profil_weg_zweitfaktor() from public, anon, authenticated;

drop trigger if exists commons_profil_weg_zweitfaktor on public.commons_profiles;
create trigger commons_profil_weg_zweitfaktor
  before delete on public.commons_profiles
  for each row execute function public.commons_profil_weg_zweitfaktor();

create or replace function public.commons_bremse_zurueck(p_schluessel text, p_sekunden integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fenster timestamptz;
begin
  v_fenster := to_timestamp(floor(extract(epoch from now()) / greatest(p_sekunden, 1)) * greatest(p_sekunden, 1));
  update public.commons_bremse
     set zaehler = greatest(zaehler - 1, 0)
   where schluessel = left(p_schluessel, 200) and fenster = v_fenster;
end $$;

revoke all on function public.commons_bremse_zurueck(text, integer) from public, anon, authenticated;
