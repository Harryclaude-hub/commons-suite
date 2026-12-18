

create table if not exists public.commons_gas_tanken (
  id            uuid primary key default gen_random_uuid(),
  commons_user   uuid not null references public.commons_profiles(id) on delete cascade,

  
  kette         text not null,
  echt          boolean not null default false,

  
  zettel_nonce  text not null,

  
  gas_wei       text,
  gebuehr_usdc  text,

  tx_gebuehr    text,   
  tx_gas        text,   

  stand         text not null default 'offen',
  fehler        text,
  erstellt_am   timestamptz not null default now(),
  fertig_am     timestamptz
);

alter table public.commons_gas_tanken enable row level security;

create unique index if not exists commons_gas_zettel_einmalig
  on public.commons_gas_tanken (kette, zettel_nonce);

create index if not exists commons_gas_nach_mensch
  on public.commons_gas_tanken (commons_user, erstellt_am desc);

alter table public.commons_gas_tanken
  drop constraint if exists commons_gas_stand_wahl;
alter table public.commons_gas_tanken
  add constraint commons_gas_stand_wahl check (stand in ('offen', 'bezahlt', 'fertig', 'fehler'));

create or replace view public.commons_gas_heute as
  select commons_user, kette, echt, count(*) as anzahl
  from public.commons_gas_tanken
  where erstellt_am > now() - interval '24 hours'
    and stand in ('offen', 'bezahlt', 'fertig')
  group by commons_user, kette, echt;

