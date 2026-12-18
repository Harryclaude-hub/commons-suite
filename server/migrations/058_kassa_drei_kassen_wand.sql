

create or replace function public.commons_kassa_platz_pruefen() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  if new.stand is distinct from 'dabei' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.stand = 'dabei' then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('commons_kassa_platz:' || new.person::text, 0));
  select count(*) into n
    from public.commons_kassa_mitglieder m
    join public.commons_kassen k on k.id = m.kassa
   where m.person = new.person
     and m.stand = 'dabei'
     and k.archiviert_am is null
     and m.kassa <> new.kassa;
  if n >= 3 then
    raise exception 'commons_kassa_drei_kassen';
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_platz_pruefen() from public, anon, authenticated;

drop trigger if exists commons_kassa_drei_kassen on public.commons_kassa_mitglieder;
create trigger commons_kassa_drei_kassen
  before insert or update of stand on public.commons_kassa_mitglieder
  for each row execute function public.commons_kassa_platz_pruefen();
