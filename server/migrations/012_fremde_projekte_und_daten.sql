

alter table public.commons_programs
  add column if not exists eingebaut  boolean not null default false,
  add column if not exists kurz       text,
  add column if not exists farbe      text,
  add column if not exists einheit    text,
  add column if not exists art        text not null default 'allgemein',
  add column if not exists daten_url  text,
  add column if not exists besitzer   uuid references public.commons_profiles(id) on delete set null,
  add column if not exists freigegeben boolean not null default true,
  add column if not exists erstellt_am timestamptz not null default now();

alter table public.commons_programs
  drop constraint if exists commons_programs_farbe_form;
alter table public.commons_programs
  add constraint commons_programs_farbe_form check (farbe is null or farbe ~ '^#[0-9a-fA-F]{6}$');

alter table public.commons_programs
  drop constraint if exists commons_programs_kurz_form;
alter table public.commons_programs
  add constraint commons_programs_kurz_form check (kurz is null or kurz ~ '^[A-Za-z0-9]{1,3}$');

alter table public.commons_programs
  drop constraint if exists commons_programs_art_wahl;
alter table public.commons_programs
  add constraint commons_programs_art_wahl check (art in ('buchungen', 'tage', 'termine', 'allgemein'));

update public.commons_programs set
  eingebaut = true, freigegeben = true,
  kurz = 'KE', farbe = '#4ade80', einheit = 'Scheine', art = 'buchungen'
where id = 'receipt-capture';

update public.commons_programs set
  eingebaut = true, freigegeben = true,
  kurz = 'KT', farbe = '#2dd4bf', einheit = 'Eintraege', art = 'tage'
where id = 'ledger-board';

update public.commons_programs set
  eingebaut = true, freigegeben = true,
  kurz = 'IC', farbe = '#a3e635', einheit = 'Pruefungen', art = 'termine'
where id = 'immo-check';

create table if not exists public.commons_clients (
  id            text primary key,
  name          text not null,
  besitzer      uuid not null references public.commons_profiles(id) on delete cascade,
  geheim_hash   text not null,
  redirect      text not null,
  freigegeben   boolean not null default false,
  programm      text references public.commons_programs(id) on delete set null,
  erstellt_am   timestamptz not null default now(),
  zuletzt_genutzt timestamptz
);

alter table public.commons_clients enable row level security;

create index if not exists commons_clients_nach_besitzer on public.commons_clients (besitzer);

alter table public.commons_clients
  drop constraint if exists commons_clients_id_form;
alter table public.commons_clients
  add constraint commons_clients_id_form check (id ~ '^c_[0-9a-f]{24}$');

alter table public.commons_clients
  drop constraint if exists commons_clients_redirect_form;
alter table public.commons_clients
  add constraint commons_clients_redirect_form
  check (redirect ~ '^https://' or redirect ~ '^http://localhost(:[0-9]{2,5})?/');

create table if not exists public.commons_client_codes (
  code_hash    text primary key,
  client_id    text not null references public.commons_clients(id) on delete cascade,
  commons_user  uuid not null references public.commons_profiles(id) on delete cascade,
  redirect     text not null,
  erstellt_am  timestamptz not null default now(),
  laeuft_ab_am timestamptz not null,
  benutzt_am   timestamptz
);

alter table public.commons_client_codes enable row level security;

create index if not exists commons_client_codes_ablauf on public.commons_client_codes (laeuft_ab_am);

