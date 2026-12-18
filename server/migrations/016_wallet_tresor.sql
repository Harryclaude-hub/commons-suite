

create table if not exists public.commons_wallet_tresor (
  
  commons_user   uuid primary key references public.commons_profiles(id) on delete cascade,

  
  tresor        text not null,

  
  kdf           text not null,
  kdf_parameter jsonb not null,

  
  geholt        integer not null default 0,
  zuletzt_geholt timestamptz,

  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),

  
  constraint commons_wallet_tresor_groesse check (length(tresor) between 40 and 8192),
  constraint commons_wallet_tresor_kdf     check (kdf in ('scrypt', 'pbkdf2'))
);

alter table public.commons_wallet_tresor enable row level security;

create or replace function public.commons_wallet_tresor_geaendert()
returns trigger
language plpgsql
as $$
begin
  new.geaendert_am := now();
  return new;
end;
$$;

drop trigger if exists commons_wallet_tresor_geaendert_setzen on public.commons_wallet_tresor;

create trigger commons_wallet_tresor_geaendert_setzen
  before update on public.commons_wallet_tresor
  for each row execute function public.commons_wallet_tresor_geaendert();
