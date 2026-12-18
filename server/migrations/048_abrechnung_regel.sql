

create or replace function public.commons_kassa_regel_ok(r jsonb, p_programm text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  c_kennung constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_ganz constant text := '^[0-9]{1,11}$';
  p jsonb;
  v_summe bigint := 0;
  v_leute text[] := array[]::text[];
  v_schluessel text;
begin
  if r is null then return true; end if;
  if jsonb_typeof(r) <> 'object' or pg_column_size(r) > 16384 then return false; end if;
  for v_schluessel in select jsonb_object_keys(r) loop
    if not (v_schluessel = any (array['v', 'modus', 'posten', 'mitnehmen', 'betrag_cent', 'ab', 'von', 'am'])) then return false; end if;
  end loop;
  if coalesce(r->>'v', '') <> '1' or jsonb_typeof(r->'v') <> 'number' then return false; end if;
  if coalesce(r->>'modus', '') not in ('prozent', 'betrag') then return false; end if;
  if jsonb_typeof(r->'mitnehmen') is distinct from 'boolean' then return false; end if;
  if p_programm is null and (r->>'mitnehmen')::boolean then return false; end if;
  if coalesce(r->>'ab', '') !~ '^20[2-9][0-9]-(0[1-9]|1[0-2])$' then return false; end if;
  if coalesce(r->>'von', '') !~ c_kennung then return false; end if;
  if jsonb_typeof(r->'am') is distinct from 'string' or length(r->>'am') > 40 then return false; end if;
  if jsonb_typeof(r->'betrag_cent') = 'null' or not (r ? 'betrag_cent') then
    null;
  elsif jsonb_typeof(r->'betrag_cent') <> 'number' or (r->>'betrag_cent') !~ c_ganz
        or (r->>'betrag_cent')::bigint < 1 or (r->>'betrag_cent')::bigint > 10000000000 or p_programm is not null then
    return false;
  end if;
  if jsonb_typeof(r->'posten') is distinct from 'array' or jsonb_array_length(r->'posten') > 50 then return false; end if;
  for p in select x from jsonb_array_elements(r->'posten') x loop
    if jsonb_typeof(p) <> 'object' or coalesce(p->>'person', '') !~ c_kennung or (p->>'person') = any (v_leute) then return false; end if;
    v_leute := v_leute || (p->>'person');
    if r->>'modus' = 'prozent' then
      if (select count(*) from jsonb_object_keys(p)) <> 2 or jsonb_typeof(p->'bp') is distinct from 'number' or (p->>'bp') !~ c_ganz
         or (p->>'bp')::bigint > 10000 then return false; end if;
      v_summe := v_summe + (p->>'bp')::bigint;
    else
      if (select count(*) from jsonb_object_keys(p)) <> 2 or jsonb_typeof(p->'cent') is distinct from 'number' or (p->>'cent') !~ c_ganz
         or (p->>'cent')::bigint > 10000000000 then return false; end if;
      v_summe := v_summe + (p->>'cent')::bigint;
    end if;
  end loop;
  if r->>'modus' = 'prozent' and v_summe > 10000 then return false; end if;
  if r->>'modus' = 'betrag' and v_summe > 10000000000 then return false; end if;
  return true;
end $$;

revoke all on function public.commons_kassa_regel_ok(jsonb, text) from public, anon, authenticated;

alter table public.commons_kassen add column if not exists regel jsonb;
alter table public.commons_kassen drop constraint if exists commons_kassen_regel_form;
alter table public.commons_kassen
  add constraint commons_kassen_regel_form check (public.commons_kassa_regel_ok(regel, programm));

alter table public.commons_kassa_abrechnungen add column if not exists regel_monat text;
alter table public.commons_kassa_abrechnungen drop constraint if exists commons_kassa_abrechnungen_regel_monat_form;
alter table public.commons_kassa_abrechnungen
  add constraint commons_kassa_abrechnungen_regel_monat_form check (regel_monat is null or regel_monat ~ '^20[2-9][0-9]-(0[1-9]|1[0-2])$');

create unique index if not exists commons_kassa_regel_monat_einmal
  on public.commons_kassa_abrechnungen (kassa, regel_monat)
  where regel_monat is not null;

create or replace function public.commons_kassa_regel_monat()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  k public.commons_kassen%rowtype;
  v_erster date;
  v_letzter date;
  v_jetzt text;
begin
  if tg_op = 'UPDATE' then
    if new.regel_monat is distinct from old.regel_monat then
      perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
        'Ob eine Abrechnung aus der monatlichen Regel stammt, steht ab dem Anlegen fest.',
        'Eine neue Abrechnung anlegen.');
    end if;
    return new;
  end if;
  if new.regel_monat is null then return new; end if;
  select * into k from public.commons_kassen where id = new.kassa for update;
  if not found or k.regel is null then
    perform public.commons_kassa_halt('commons_regel_aus',
      'Fuer diese Kassa ist "Monatlich abrechnen" nicht eingeschaltet.',
      'Die Kassa neu laden.');
  end if;
  v_jetzt := to_char((now() at time zone 'Europe/Vienna')::date, 'YYYY-MM');
  if new.regel_monat < (k.regel->>'ab') or new.regel_monat >= v_jetzt then
    perform public.commons_kassa_halt('commons_regel_monat',
      'Die Regel legt nur abgelaufene Monate an, ab dem Monat, in dem sie eingeschaltet wurde.',
      'Die Kassa neu laden.');
  end if;
  v_erster := to_date(new.regel_monat || '-01', 'YYYY-MM-DD');
  v_letzter := (v_erster + interval '1 month' - interval '1 day')::date;
  if k.programm is not null then
    if new.raum is null or new.stichtag is distinct from v_letzter then
      perform public.commons_kassa_halt('commons_regel_monat',
        'In einem Raum endet die monatliche Abrechnung am letzten Tag des Monats.',
        'Die Kassa neu laden.');
    end if;
    return new;
  end if;
  if new.monat <> new.regel_monat or new.zeitraum_von is distinct from v_erster or new.zeitraum_bis is distinct from v_letzter or new.titel <> '' then
    perform public.commons_kassa_halt('commons_regel_monat',
      'Die monatliche Abrechnung gilt genau fuer den Kalendermonat.',
      'Die Kassa neu laden.');
  end if;
  if exists (select 1 from public.commons_kassa_abrechnungen a
              where a.kassa = new.kassa and a.id <> new.id and a.status <> 'verworfen'
                and ((a.zeitraum_von is not null and a.zeitraum_von <= v_letzter and a.zeitraum_bis >= v_erster)
                     or (a.zeitraum_von is null and a.monat = new.regel_monat))) then
    perform public.commons_kassa_halt('commons_regel_ueberschneidung',
      'Fuer diesen Monat gibt es schon eine Abrechnung, die ihn ganz oder teilweise abdeckt. Kein Tag wird zweimal abgerechnet.',
      'Die vorhandene Abrechnung nutzen.');
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_regel_monat() from public, anon, authenticated;

drop trigger if exists commons_kassa_regel_monat on public.commons_kassa_abrechnungen;
create trigger commons_kassa_regel_monat
  before insert or update on public.commons_kassa_abrechnungen
  for each row execute function public.commons_kassa_regel_monat();
