

alter table public.commons_kassen add column if not exists programm text;
alter table public.commons_projekte add column if not exists programm text;
alter table public.commons_kassa_mitglieder add column if not exists programm text;
alter table public.commons_projekt_mitglieder add column if not exists programm text;

alter table public.commons_kassen drop constraint if exists commons_kassen_programm_form;
alter table public.commons_kassen
  add constraint commons_kassen_programm_form check (programm is null or programm ~ '^[a-z][a-z0-9-]{2,29}$');
alter table public.commons_projekte drop constraint if exists commons_projekte_programm_form;
alter table public.commons_projekte
  add constraint commons_projekte_programm_form check (programm is null or programm ~ '^[a-z][a-z0-9-]{2,29}$');

do $$
declare
  t record;
  r record;
  v_spalte smallint;
begin
  for t in select * from (values
      ('public.commons_kassa_mitglieder'::regclass, 'commons_kassa_mitglieder_stand_check',
       'check (stand in (''eingeladen'', ''dabei'', ''abgelehnt'', ''ausgetreten'', ''entfernt'', ''angefragt''))'),
      ('public.commons_projekt_mitglieder'::regclass, 'commons_projekt_mitglieder_stand_check',
       'check (stand in (''eingeladen'', ''dabei'', ''abgelehnt'', ''ausgetreten'', ''angefragt''))')
    ) as x(tab, name, def) loop
    select attnum into v_spalte from pg_attribute where attrelid = t.tab and attname = 'stand' and not attisdropped;
    if exists (select 1 from pg_constraint c
                where c.conrelid = t.tab and c.contype = 'c' and c.conname = t.name
                  and c.conkey = array[v_spalte] and pg_get_constraintdef(c.oid) like '%''angefragt''%') then
      continue;
    end if;
    for r in select c.conname from pg_constraint c
              where c.conrelid = t.tab and c.contype = 'c' and c.conkey = array[v_spalte] loop
      execute format('alter table %s drop constraint %I', t.tab, r.conname);
    end loop;
    execute format('alter table %s add constraint %I %s', t.tab, t.name, t.def);
  end loop;
end
$$;

alter table public.commons_kassa_mitglieder drop constraint if exists commons_kassa_mitglieder_anfrage_rolle;
alter table public.commons_kassa_mitglieder
  add constraint commons_kassa_mitglieder_anfrage_rolle check (stand <> 'angefragt' or rolle = 'mitarbeiter');
alter table public.commons_projekt_mitglieder drop constraint if exists commons_projekt_mitglieder_anfrage_rolle;
alter table public.commons_projekt_mitglieder
  add constraint commons_projekt_mitglieder_anfrage_rolle check (stand <> 'angefragt' or rolle = 'mitarbeiter');

create unique index if not exists commons_programm_einmal_kassa
  on public.commons_kassa_mitglieder (person, programm)
  where programm is not null and stand in ('eingeladen', 'dabei', 'angefragt');
create unique index if not exists commons_programm_einmal_projekt
  on public.commons_projekt_mitglieder (person, programm)
  where programm is not null and stand in ('eingeladen', 'dabei', 'angefragt');

create or replace function public.commons_programm_fest()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.programm is distinct from old.programm then
    perform public.commons_kassa_halt('commons_programm_fest',
      'Zu welchem Programm ein Raum gehoert, steht beim Anlegen fest und aendert sich nie.',
      'Einen neuen Raum anlegen.');
  end if;
  return new;
end $$;

revoke all on function public.commons_programm_fest() from public, anon, authenticated;

drop trigger if exists commons_programm_kassa_fest on public.commons_kassen;
create trigger commons_programm_kassa_fest
  before update of programm on public.commons_kassen
  for each row execute function public.commons_programm_fest();
drop trigger if exists commons_programm_projekt_fest on public.commons_projekte;
create trigger commons_programm_projekt_fest
  before update of programm on public.commons_projekte
  for each row execute function public.commons_programm_fest();

create or replace function public.commons_programm_kassa_mitglied()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_archiv boolean;
  v_neu_angefragt boolean;
begin
  select k.programm, k.archiviert_am is not null into new.programm, v_archiv
    from public.commons_kassen k where k.id = new.kassa;

  if tg_op = 'INSERT' then
    v_neu_angefragt := new.stand = 'angefragt';
  else
    v_neu_angefragt := new.stand = 'angefragt' and old.stand <> 'angefragt';
  end if;
  if v_neu_angefragt then
    if new.programm is null then
      perform public.commons_kassa_halt('commons_programm_anfrage',
        'Anfragen gibt es nur bei Raeumen eines Programms. In eine freie Kassa kommt man nur mit Einladung.',
        'Den Inhaber bitten, dich einzuladen.');
    end if;
    if coalesce(v_archiv, false) then
      perform public.commons_kassa_halt('commons_kassa_archiviert',
        'Diese Kassa ist archiviert und nur noch lesbar.', 'Der Inhaber stellt sie zuerst wieder her.');
    end if;
  end if;
  return new;
end $$;

revoke all on function public.commons_programm_kassa_mitglied() from public, anon, authenticated;

drop trigger if exists commons_programm_kassa_mitglied on public.commons_kassa_mitglieder;
create trigger commons_programm_kassa_mitglied
  before insert or update on public.commons_kassa_mitglieder
  for each row execute function public.commons_programm_kassa_mitglied();

create or replace function public.commons_programm_projekt_mitglied()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_neu_angefragt boolean;
begin
  select case when p.geloescht_am is null and p.archiviert_am is null then p.programm end into new.programm
    from public.commons_projekte p where p.id = new.projekt;
  if tg_op = 'INSERT' then
    v_neu_angefragt := new.stand = 'angefragt';
  else
    v_neu_angefragt := new.stand = 'angefragt' and old.stand <> 'angefragt';
  end if;
  if v_neu_angefragt and new.programm is null then
    perform public.commons_kassa_halt('commons_programm_anfrage',
      'Anfragen gibt es nur bei Raeumen eines Programms, die es noch gibt. In ein freies Projekt kommt man nur mit Einladung.',
      'Den Inhaber bitten, dich einzuladen.');
  end if;
  return new;
end $$;

revoke all on function public.commons_programm_projekt_mitglied() from public, anon, authenticated;

drop trigger if exists commons_programm_projekt_mitglied on public.commons_projekt_mitglieder;
create trigger commons_programm_projekt_mitglied
  before insert or update on public.commons_projekt_mitglieder
  for each row execute function public.commons_programm_projekt_mitglied();

create or replace function public.commons_programm_kassa_archiv()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.commons_kassa_mitglieder set stand = 'entfernt', antwort_am = now()
   where kassa = new.id and stand = 'eingeladen';
  update public.commons_kassa_mitglieder set stand = 'abgelehnt', antwort_am = now()
   where kassa = new.id and stand = 'angefragt';
  return null;
end $$;

revoke all on function public.commons_programm_kassa_archiv() from public, anon, authenticated;

drop trigger if exists commons_programm_kassa_archiv on public.commons_kassen;
create trigger commons_programm_kassa_archiv
  after update of archiviert_am on public.commons_kassen
  for each row
  when (old.archiviert_am is null and new.archiviert_am is not null and new.programm is not null)
  execute function public.commons_programm_kassa_archiv();

create or replace function public.commons_programm_projekt_weg()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.commons_projekt_mitglieder set stand = 'abgelehnt', antwort_am = now()
   where projekt = new.id and stand = 'angefragt';
  update public.commons_projekt_mitglieder set programm = null
   where projekt = new.id and programm is not null;
  return null;
end $$;

revoke all on function public.commons_programm_projekt_weg() from public, anon, authenticated;

drop trigger if exists commons_programm_projekt_weg on public.commons_projekte;
create trigger commons_programm_projekt_weg
  after update of geloescht_am, archiviert_am on public.commons_projekte
  for each row
  when (new.programm is not null and (old.geloescht_am is null and old.archiviert_am is null)
        and (new.geloescht_am is not null or new.archiviert_am is not null))
  execute function public.commons_programm_projekt_weg();

