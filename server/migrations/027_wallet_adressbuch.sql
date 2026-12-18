

create table if not exists public.commons_wallet_adresse (
  commons_user  uuid primary key references public.commons_profiles(id) on delete cascade,

  
  evm          text,
  btc          text,

  gesetzt_am   timestamptz not null default now(),

  
  constraint commons_wadr_nicht_leer check (evm is not null or btc is not null),

  
  constraint commons_wadr_evm_form check (evm is null or evm ~ '^0x[0-9a-fA-F]{40}$'),
  constraint commons_wadr_btc_form check (btc is null or length(btc) between 14 and 90)
);

alter table public.commons_wallet_adresse enable row level security;

create unique index if not exists commons_wadr_evm_einmalig
  on public.commons_wallet_adresse (lower(evm))
  where evm is not null;

