

create table if not exists public.commons_kassen_ordner (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  geteilt boolean not null default false,
  erstellt_von uuid not null references public.commons_profiles(id) on delete cascade,
  erstellt_am timestamptz not null default now(),
  geaendert_am timestamptz not null default now()
);
alter table public.commons_kassen_ordner drop constraint if exists commons_kassen_ordner_name_form;
alter table public.commons_kassen_ordner
  add constraint commons_kassen_ordner_name_form check (
    char_length(name) between 1 and 60
    and name = btrim(name)
    and name !~ '[[:cntrl:]\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb]'
  );
create index if not exists commons_kassen_ordner_von on public.commons_kassen_ordner (erstellt_von);

create table if not exists public.commons_kassen_ordner_mitglieder (
  ordner uuid not null references public.commons_kassen_ordner(id) on delete cascade,
  person uuid not null references public.commons_profiles(id) on delete cascade,
  seit timestamptz not null default now(),
  primary key (ordner, person)
);
create index if not exists commons_kassen_ordner_mitglieder_person on public.commons_kassen_ordner_mitglieder (person);

create table if not exists public.commons_kassen_ordner_kassen (
  ordner uuid not null references public.commons_kassen_ordner(id) on delete cascade,
  kassa uuid not null references public.commons_kassen(id) on delete cascade,
  seit timestamptz not null default now(),
  primary key (ordner, kassa)
);
create index if not exists commons_kassen_ordner_kassen_kassa on public.commons_kassen_ordner_kassen (kassa);

alter table public.commons_kassen_ordner enable row level security;
alter table public.commons_kassen_ordner_mitglieder enable row level security;
alter table public.commons_kassen_ordner_kassen enable row level security;
revoke all on table public.commons_kassen_ordner from public, anon, authenticated;
revoke all on table public.commons_kassen_ordner_mitglieder from public, anon, authenticated;
revoke all on table public.commons_kassen_ordner_kassen from public, anon, authenticated;

create or replace function public.commons_kassen_ordner_fest()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id <> old.id or new.erstellt_von <> old.erstellt_von or new.erstellt_am <> old.erstellt_am or new.geteilt <> old.geteilt then
    perform public.commons_kassa_halt('commons_ordner_fest',
      'Kennung, Anleger und Art (privat oder geteilt) eines Ordners aendern sich nie.',
      'Einen neuen Ordner anlegen.');
  end if;
  new.geaendert_am := now();
  return new;
end $$;
revoke all on function public.commons_kassen_ordner_fest() from public, anon, authenticated;
drop trigger if exists commons_kassen_ordner_fest on public.commons_kassen_ordner;
create trigger commons_kassen_ordner_fest before update on public.commons_kassen_ordner
  for each row execute function public.commons_kassen_ordner_fest();

create or replace function public.commons_kassen_ordner_mitglied_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  o record;
  v_anzahl integer;
begin
  if tg_op = 'UPDATE' then
    perform public.commons_kassa_halt('commons_ordner_fest',
      'Mitglieder eines Ordners werden nur hinzugefuegt oder entfernt, nie geaendert.', 'Neu laden.');
  end if;
  select * into o from public.commons_kassen_ordner where id = new.ordner for update;
  if not found then
    perform public.commons_kassa_halt('commons_ordner_unbekannt', 'Diesen Ordner gibt es nicht.', 'Neu laden.');
  end if;
  if not o.geteilt and new.person <> o.erstellt_von then
    perform public.commons_kassa_halt('commons_ordner_privat',
      'Einen privaten Ordner sieht nur, wer ihn angelegt hat.', 'Einen geteilten Ordner anlegen.');
  end if;
  if new.person <> o.erstellt_von and not exists (
       select 1 from public.commons_kassen_ordner_mitglieder where ordner = new.ordner and person = o.erstellt_von) then
    perform public.commons_kassa_halt('commons_ordner_form',
      'Zuerst kommt, wer den Ordner angelegt hat, dann die anderen.', 'Neu laden.');
  end if;
  select count(*) into v_anzahl from public.commons_kassen_ordner_mitglieder where ordner = new.ordner;
  if v_anzahl >= 20 then
    perform public.commons_kassa_halt('commons_ordner_zu_viele', 'Ein Ordner hat hoechstens 20 Personen.', 'Weniger Personen waehlen.');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('commons_kassen_ordner_person:' || new.person::text, 0));
  select count(*) into v_anzahl from public.commons_kassen_ordner_mitglieder where person = new.person;
  if v_anzahl >= 30 then
    perform public.commons_kassa_halt('commons_ordner_grenze', 'Eine Person hat hoechstens 30 Ordner.', 'Einen alten Ordner aufloesen oder verlassen.');
  end if;
  if exists (
       select 1 from public.commons_kassen_ordner_kassen ok
        where ok.ordner = new.ordner
          and not exists (select 1 from public.commons_kassa_mitglieder km
                           where km.kassa = ok.kassa and km.person = new.person and km.stand = 'dabei')) then
    perform public.commons_kassa_halt('commons_ordner_nicht_gemeinsam',
      'In einen geteilten Ordner kommt nur, wer in jeder seiner Kassen dabei ist.', 'Andere Kassen oder Personen waehlen.');
  end if;
  return new;
end $$;
revoke all on function public.commons_kassen_ordner_mitglied_regeln() from public, anon, authenticated;
drop trigger if exists commons_kassen_ordner_mitglied_regeln on public.commons_kassen_ordner_mitglieder;
create trigger commons_kassen_ordner_mitglied_regeln before insert or update on public.commons_kassen_ordner_mitglieder
  for each row execute function public.commons_kassen_ordner_mitglied_regeln();

create or replace function public.commons_kassen_ordner_kassa_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_anzahl integer;
begin
  if tg_op = 'UPDATE' then
    perform public.commons_kassa_halt('commons_ordner_fest',
      'Kassen eines Ordners werden nur hinzugefuegt oder entfernt, nie geaendert.', 'Neu laden.');
  end if;
  perform 1 from public.commons_kassen_ordner where id = new.ordner for update;
  if not found then
    perform public.commons_kassa_halt('commons_ordner_unbekannt', 'Diesen Ordner gibt es nicht.', 'Neu laden.');
  end if;
  select count(*) into v_anzahl from public.commons_kassen_ordner_kassen where ordner = new.ordner;
  if v_anzahl >= 20 then
    perform public.commons_kassa_halt('commons_ordner_zu_viele', 'Ein Ordner hat hoechstens 20 Kassen.', 'Eine Kassa herausnehmen oder einen zweiten Ordner anlegen.');
  end if;
  if not exists (select 1 from public.commons_kassen_ordner_mitglieder where ordner = new.ordner) then
    perform public.commons_kassa_halt('commons_ordner_form', 'Ein Ordner ohne Mitglied bekommt keine Kassa.', 'Neu laden.');
  end if;

  perform 1 from public.commons_kassa_mitglieder km
   where km.kassa = new.kassa and km.person in (select person from public.commons_kassen_ordner_mitglieder where ordner = new.ordner)
     for share;
  if exists (
       select 1 from public.commons_kassen_ordner_mitglieder om
        where om.ordner = new.ordner
          and not exists (select 1 from public.commons_kassa_mitglieder km
                           where km.kassa = new.kassa and km.person = om.person and km.stand = 'dabei')) then
    perform public.commons_kassa_halt('commons_ordner_nicht_gemeinsam',
      'In einen Ordner kommt nur eine Kassa, in der jedes Mitglied des Ordners dabei ist.', 'Andere Kassen waehlen.');
  end if;
  return new;
end $$;
revoke all on function public.commons_kassen_ordner_kassa_regeln() from public, anon, authenticated;
drop trigger if exists commons_kassen_ordner_kassa_regeln on public.commons_kassen_ordner_kassen;
create trigger commons_kassen_ordner_kassa_regeln before insert or update on public.commons_kassen_ordner_kassen
  for each row execute function public.commons_kassen_ordner_kassa_regeln();

create or replace function public.commons_kassen_ordner_austritt()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.stand = 'dabei' and (tg_op = 'DELETE' or new.stand is distinct from 'dabei') then
    delete from public.commons_kassen_ordner_kassen ok
     where ok.kassa = old.kassa
       and ok.ordner in (select om.ordner from public.commons_kassen_ordner_mitglieder om where om.person = old.person);
  end if;
  return null;
end $$;
revoke all on function public.commons_kassen_ordner_austritt() from public, anon, authenticated;
drop trigger if exists commons_kassen_ordner_austritt on public.commons_kassa_mitglieder;
create trigger commons_kassen_ordner_austritt after update of stand or delete on public.commons_kassa_mitglieder
  for each row execute function public.commons_kassen_ordner_austritt();

