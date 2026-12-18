

create table if not exists public.commons_bremse (
  schluessel text not null,
  fenster    timestamptz not null,
  zaehler    integer not null default 0,
  primary key (schluessel, fenster)
);
alter table public.commons_bremse enable row level security;

create or replace function public.commons_bremse_zaehle(p_schluessel text, p_sekunden integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fenster timestamptz;
  v_stand   integer;
begin

  v_fenster := to_timestamp(floor(extract(epoch from now()) / greatest(p_sekunden, 1)) * greatest(p_sekunden, 1));
  insert into public.commons_bremse (schluessel, fenster, zaehler)
  values (left(p_schluessel, 200), v_fenster, 1)
  on conflict (schluessel, fenster)
  do update set zaehler = public.commons_bremse.zaehler + 1
  returning zaehler into v_stand;

  if v_stand = 1 then
    delete from public.commons_bremse where fenster < now() - interval '1 day';
  end if;

  return v_stand;
end $$;

revoke all on function public.commons_bremse_zaehle(text, integer) from public, anon, authenticated;

create or replace function public.commons_nur_programm_konten()
returns trigger
language plpgsql
as $$
begin
  if new.email is null
     or not (new.email like '%@ohne-mail.ledger-board.at'
          or new.email like '%@ohne-mail.immo-check.at') then
    raise exception 'Konten gibt es nur ueber COMMONS.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists commons_kein_fremdes_konto on auth.users;
create trigger commons_kein_fremdes_konto
  before insert on auth.users
  for each row execute function public.commons_nur_programm_konten();
