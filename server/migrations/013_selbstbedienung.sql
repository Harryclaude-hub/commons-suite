

alter table public.commons_clients
  add column if not exists art               text not null default 'login',
  add column if not exists daten_url         text,
  add column if not exists programm_kennung  text;

alter table public.commons_clients
  drop constraint if exists commons_clients_art_wahl;
alter table public.commons_clients
  add constraint commons_clients_art_wahl check (art in ('login', 'programm'));

alter table public.commons_clients
  drop constraint if exists commons_clients_kennung_form;
alter table public.commons_clients
  add constraint commons_clients_kennung_form check (
    programm_kennung is null
    or programm_kennung ~ '^[a-z][a-z0-9-]{2,29}$'
  );

create unique index if not exists commons_clients_kennung_einmalig
  on public.commons_clients (programm_kennung)
  where programm_kennung is not null;

alter table public.commons_clients
  drop constraint if exists commons_clients_daten_form;
alter table public.commons_clients
  add constraint commons_clients_daten_form check (
    daten_url is null
    or daten_url ~ '^https://'
    or daten_url ~ '^http://localhost(:[0-9]{2,5})?/'
  );

alter table public.commons_programs
  add column if not exists aus_client text references public.commons_clients(id) on delete set null,
  add column if not exists katalog    jsonb,
  add column if not exists katalog_am timestamptz;

