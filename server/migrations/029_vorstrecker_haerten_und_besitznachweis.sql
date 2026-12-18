
create table if not exists public.commons_gas_angebot (
  id            uuid primary key default gen_random_uuid(),
  commons_user   uuid not null references public.commons_profiles(id) on delete cascade,
  kette         text not null,
  zettel_nonce  text not null,
  gas_wei       text not null,
  gebuehr_usdc  text not null,
  frei          boolean not null default false,
  ziel_hash     text,
  gueltig_bis   timestamptz not null,
  verbraucht_am timestamptz,
  erstellt_am   timestamptz not null default now()
);

alter table public.commons_gas_angebot drop constraint if exists commons_gas_angebot_form;
alter table public.commons_gas_angebot add constraint commons_gas_angebot_form check (
  zettel_nonce ~ '^0x[0-9a-f]{64}$'
  and gas_wei ~ '^[0-9]{1,30}$'
  and gebuehr_usdc ~ '^[0-9]{1,30}$'
  and (ziel_hash is null or ziel_hash ~ '^[0-9a-f]{64}$')
);

alter table public.commons_gas_angebot enable row level security;
revoke all on table public.commons_gas_angebot from anon, authenticated;

create unique index if not exists commons_gas_angebot_nonce
  on public.commons_gas_angebot (kette, zettel_nonce);
create index if not exists commons_gas_angebot_mensch
  on public.commons_gas_angebot (commons_user, kette, frei, erstellt_am desc);
create index if not exists commons_gas_angebot_ablauf
  on public.commons_gas_angebot (gueltig_bis);
alter table public.commons_gas_tanken add column if not exists kosten_wei text;
alter table public.commons_gas_tanken add column if not exists gas_am timestamptz;

alter table public.commons_gas_tanken drop constraint if exists commons_gas_stand_wahl;
alter table public.commons_gas_tanken add constraint commons_gas_stand_wahl
  check (stand in ('offen', 'bezahlt', 'fertig', 'fehler', 'haengt'));
create index if not exists commons_gas_offen
  on public.commons_gas_tanken (commons_user, kette, erstellt_am)
  where stand in ('offen', 'haengt', 'bezahlt');
create or replace function public.commons_gas_vormerken(
  p_user uuid, p_kette text, p_echt boolean, p_nonce text,
  p_gas_wei text, p_gebuehr text, p_kosten_wei text,
  p_max integer, p_budget_wei text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_anzahl integer;
  v_summe  numeric;
  v_id     uuid;
begin
  if p_gas_wei !~ '^[0-9]{1,40}$' or p_gebuehr !~ '^[0-9]{1,78}$'
     or p_kosten_wei !~ '^[0-9]{1,40}$'
     or (p_budget_wei is not null and p_budget_wei !~ '^[0-9]{1,40}$') then
    raise exception 'commons_vormerken_form';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('commons_gas:' || p_kette, 0));

  select count(*) into v_anzahl from public.commons_gas_tanken
   where commons_user = p_user and kette = p_kette
     and erstellt_am > now() - interval '24 hours';
  if v_anzahl >= p_max then
    raise exception 'commons_deckel_mensch';
  end if;

  select coalesce(sum(
           (case when gas_wei ~ '^[0-9]{1,40}$' then gas_wei::numeric else 0 end) +
           (case when kosten_wei ~ '^[0-9]{1,40}$' then kosten_wei::numeric else 0 end)), 0)
    into v_summe from public.commons_gas_tanken
   where kette = p_kette and erstellt_am > now() - interval '24 hours';
  if p_budget_wei is not null
     and v_summe + p_gas_wei::numeric + p_kosten_wei::numeric > p_budget_wei::numeric then
    raise exception 'commons_deckel_kette';
  end if;
  insert into public.commons_gas_tanken
    (commons_user, kette, echt, zettel_nonce, gas_wei, gebuehr_usdc, kosten_wei)
  values (p_user, p_kette, p_echt, lower(p_nonce), p_gas_wei, p_gebuehr, p_kosten_wei)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.commons_gas_vormerken(uuid, text, boolean, text, text, text, text, integer, text)
  from public, anon, authenticated;
create table if not exists public.commons_relayer_sperre (
  kette     text primary key,
  inhaber   uuid,
  bis       timestamptz not null default 'epoch',
  naechste  bigint,
  aus       boolean not null default false
);

alter table public.commons_relayer_sperre enable row level security;
revoke all on table public.commons_relayer_sperre from anon, authenticated;
create or replace function public.commons_relayer_sperre_nehmen(
  p_kette text, p_inhaber uuid, p_sekunden integer, p_trotz_aus boolean default false
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.commons_relayer_sperre%rowtype;
begin
  insert into public.commons_relayer_sperre (kette) values (p_kette)
    on conflict (kette) do nothing;
  select * into v from public.commons_relayer_sperre where kette = p_kette for update;
  if v.aus and not coalesce(p_trotz_aus, false) then
    raise exception 'commons_relayer_aus';
  end if;
  if v.inhaber is not null and v.inhaber <> p_inhaber and v.bis > now() then
    return null;
  end if;
  update public.commons_relayer_sperre
     set inhaber = p_inhaber,
         bis = now() + make_interval(secs => least(greatest(coalesce(p_sekunden, 60), 10), 120))
   where kette = p_kette;
  return coalesce(v.naechste, -1);
end $$;
create or replace function public.commons_relayer_nonce_merken(
  p_kette text, p_inhaber uuid, p_nonce bigint, p_genau boolean default false
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_genau, false) then
    update public.commons_relayer_sperre
       set naechste = greatest(p_nonce + 1, 0)
     where kette = p_kette and inhaber = p_inhaber and bis > now();
  else
    update public.commons_relayer_sperre
       set naechste = greatest(coalesce(naechste, 0), p_nonce + 1)
     where kette = p_kette and inhaber = p_inhaber and bis > now();
  end if;
  return found;
end $$;
create or replace function public.commons_relayer_sperre_lassen(p_kette text, p_inhaber uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.commons_relayer_sperre set inhaber = null, bis = 'epoch'
   where kette = p_kette and inhaber = p_inhaber;
$$;

revoke all on function public.commons_relayer_sperre_nehmen(text, uuid, integer, boolean)
  from public, anon, authenticated;
revoke all on function public.commons_relayer_nonce_merken(text, uuid, bigint, boolean)
  from public, anon, authenticated;
revoke all on function public.commons_relayer_sperre_lassen(text, uuid)
  from public, anon, authenticated;
alter table public.commons_wallet_adresse add column if not exists nachweis text;
alter table public.commons_wallet_adresse add column if not exists nachweis_zeit bigint;

alter table public.commons_wallet_adresse drop constraint if exists commons_wadr_nachweis_form;
alter table public.commons_wallet_adresse add constraint commons_wadr_nachweis_form check (
  (nachweis is null and nachweis_zeit is null)
  or (nachweis ~ '^0x[0-9a-f]{128}(1b|1c)$' and nachweis_zeit > 0)
);
