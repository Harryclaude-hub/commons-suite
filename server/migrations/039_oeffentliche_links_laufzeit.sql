

alter table public.commons_oeffentlich add column if not exists laeuft_ab_am timestamptz;

create index if not exists commons_oeffentlich_ablauf on public.commons_oeffentlich (laeuft_ab_am)
  where laeuft_ab_am is not null;

create or replace function public.commons_oeffentlich_hoechstens_zwei()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.geloescht_am is null and (new.laeuft_ab_am is null or new.laeuft_ab_am > now()) then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('commons_oeffentlich:' || new.besitzer::text || ':' || new.program, 0));
    if (select count(*) from public.commons_oeffentlich o
        where o.besitzer = new.besitzer and o.program = new.program
          and o.geloescht_am is null
          and (o.laeuft_ab_am is null or o.laeuft_ab_am > now())
          and o.id <> new.id) >= 2 then
      raise exception 'commons_oeffentlich: hoechstens zwei aktive Links je Programm'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.commons_oeffentlich_hoechstens_zwei() from public, anon, authenticated;

drop trigger if exists commons_oeffentlich_hoechstens_zwei on public.commons_oeffentlich;
create trigger commons_oeffentlich_hoechstens_zwei
  before insert or update of geloescht_am, laeuft_ab_am, besitzer, program on public.commons_oeffentlich
  for each row execute function public.commons_oeffentlich_hoechstens_zwei();
