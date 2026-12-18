
do $$
begin
  if to_regclass('public.commons_kn_programme') is null then
    create table public.commons_kn_programme (
      kassa    uuid not null references public.commons_kassen(id) on delete restrict,
      programm text not null check (programm ~ '^[a-z][a-z0-9-]{2,29}$'),
      ab       date not null,
      primary key (kassa, programm)
    );
    insert into public.commons_kn_programme (kassa, programm, ab)
      select id, programm, coalesce(zeitraum_ab, (erstellt_am at time zone 'Europe/Vienna')::date)
      from public.commons_kassen where programm is not null;
  end if;
end $$;

alter table public.commons_kn_posten add column if not exists wann text not null default 'vor';
alter table public.commons_kn_posten add column if not exists person uuid references public.commons_profiles(id) on delete cascade;
alter table public.commons_kn_abrechnungen add column if not exists art text not null default 'zeitraum';
alter table public.commons_kn_buchungen add column if not exists abrechnung uuid references public.commons_kn_abrechnungen(id) on delete restrict;
create index if not exists commons_kn_posten_person on public.commons_kn_posten (person);
create index if not exists commons_kn_buchungen_abrechnung on public.commons_kn_buchungen (abrechnung);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_kn_posten_wann' and conrelid = 'public.commons_kn_posten'::regclass) then
    alter table public.commons_kn_posten add constraint commons_kn_posten_wann check (wann in ('vor', 'nach') and (wann = 'nach' or person is null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commons_kn_abrechnungen_art' and conrelid = 'public.commons_kn_abrechnungen'::regclass) then
    alter table public.commons_kn_abrechnungen add constraint commons_kn_abrechnungen_art
      check (art in ('zeitraum', 'betrag') and (art = 'zeitraum' or (raum is null and programm_cent = 0 and von = bis)));
  end if;
end $$;
alter table public.commons_kn_abrechnungen drop constraint if exists commons_kn_abrechnungen_raum_check;
alter table public.commons_kn_abrechnungen add constraint commons_kn_abrechnungen_raum_check
  check (raum is null or (jsonb_typeof(raum) = 'object' and pg_column_size(raum) <= 262144));

create table if not exists public.commons_kn_unterschriften (
  abrechnung uuid not null references public.commons_kn_abrechnungen(id) on delete restrict,
  person     uuid not null references public.commons_profiles(id) on delete cascade,
  am         timestamptz not null default now(),
  primary key (abrechnung, person)
);
create index if not exists commons_kn_unterschriften_person on public.commons_kn_unterschriften (person);

alter table public.commons_kn_programme enable row level security;
alter table public.commons_kn_unterschriften enable row level security;
revoke all on table public.commons_kn_programme from public, anon, authenticated;
revoke all on table public.commons_kn_unterschriften from public, anon, authenticated;
create or replace function public.commons_kn_unterschrift_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    perform public.commons_kassa_halt('commons_kn_unterschrift_fest', 'Eine Unterschrift wird nie geaendert.', 'Sie bleibt, wie sie ist.');
  end if;
  if not exists (select 1 from public.commons_kn_abrechnungen a, lateral jsonb_array_elements(a.ergebnis->'personen') e
                 where a.id = new.abrechnung and a.status = 'gilt' and e.value->>'person' = new.person::text) then
    perform public.commons_kassa_halt('commons_kn_unterschrift_nicht', 'Unterschreiben kann nur, wer in einer gueltigen Abrechnung steht.', 'Die Kassa neu laden.');
  end if;
  new.am := now();
  return new;
end $$;
revoke all on function public.commons_kn_unterschrift_regeln() from public, anon, authenticated;
drop trigger if exists commons_kn_unterschrift_regeln on public.commons_kn_unterschriften;
create trigger commons_kn_unterschrift_regeln
  before insert or update on public.commons_kn_unterschriften
  for each row execute function public.commons_kn_unterschrift_regeln();
create or replace function public.commons_kn_buchung_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  fest date;
  k    uuid;
  t    date;
begin
  if tg_op = 'DELETE' then k := old.kassa; t := old.tag; else k := new.kassa; t := new.tag; end if;
  select max(bis) into fest from public.commons_kn_abrechnungen where kassa = k and status = 'gilt' and art = 'zeitraum';
  if fest is not null and t <= fest then
    perform public.commons_kassa_halt('commons_kn_tag_abgerechnet',
      'Bis ' || to_char(fest, 'DD.MM.YYYY') || ' ist schon abgerechnet. Eine Buchung fuer einen solchen Tag wuerde nie gezaehlt.',
      'Die Buchung auf einen Tag nach der letzten Abrechnung legen.');
  end if;
  if tg_op = 'UPDATE' then
    if old.kassa <> new.kassa or old.abrechnung is not null or new.abrechnung is not null then
      perform public.commons_kassa_halt('commons_kn_buchung_fest', 'Diese Buchung wird nicht geaendert.', 'Neu anlegen.');
    end if;
    if fest is not null and old.tag <= fest then
      perform public.commons_kassa_halt('commons_kn_tag_abgerechnet', 'Diese Buchung ist schon abgerechnet.', 'Sie bleibt, wie sie ist.');
    end if;
  end if;
  if tg_op = 'DELETE' then
    if old.abrechnung is not null and exists (select 1 from public.commons_kn_abrechnungen where id = old.abrechnung and status = 'gilt') then
      perform public.commons_kassa_halt('commons_kn_buchung_fest', 'Diese Buchung gehoert zu einer Auszahlung.', 'Die Auszahlung verwerfen, dann geht die Buchung mit.');
    end if;
    return old;
  end if;
  return new;
end $$;
revoke all on function public.commons_kn_buchung_regeln() from public, anon, authenticated;
create or replace function public.commons_kn_abrechnung_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  kz         record;
  fest       date;
  heute      date := (now() at time zone 'Europe/Vienna')::date;
  hand       bigint;
  rest       bigint;
  frei       bigint;
  got        bigint;
  want       bigint;
  p          record;
  a          record;
  e          jsonb;
  n_anteile  integer;
  summe_bp   integer;
  summe_brutto bigint := 0;
  summe_netto  bigint := 0;
  n_posten   integer;
  el         jsonb;
  c          bigint;
  brutto     bigint;
  netto      bigint;
  nach       jsonb := '{}'::jsonb;
  n_prog     integer;
  summe_prog bigint := 0;
  prog_da    text[] := '{}';
begin
  if new.status <> 'gilt' or new.verworfen_am is not null then
    perform public.commons_kassa_halt('commons_kn_neu_gilt', 'Eine neue Abrechnung gilt.', 'Verworfen wird nur eine bestehende.');
  end if;
  select id, archiviert_am into kz from public.commons_kassen where id = new.kassa for update;
  if not found then
    perform public.commons_kassa_halt('commons_kn_keine_kassa', 'Diese Kassa gibt es nicht.', 'Die Kassa neu laden.');
  end if;
  if kz.archiviert_am is not null then
    perform public.commons_kassa_halt('commons_kn_archiviert', 'Die Kassa ist archiviert.', 'Sie rechnet nicht mehr ab.');
  end if;
  select max(bis) into fest from public.commons_kn_abrechnungen where kassa = new.kassa and status = 'gilt' and art = 'zeitraum';
  if new.art = 'betrag' then
    if new.von <> heute or new.auto or new.hand_cent <> new.basis_cent then
      perform public.commons_kassa_halt('commons_kn_betrag_form', 'Ein fester Betrag wird heute ausgezahlt.', 'Neu laden und noch einmal abrechnen.');
    end if;
    if fest is not null and heute <= fest then
      perform public.commons_kassa_halt('commons_kn_betrag_heute', 'Heute ist schon abgerechnet.', 'Den festen Betrag ab morgen auszahlen.');
    end if;
  else
    if fest is not null and new.von <= fest then
      perform public.commons_kassa_halt('commons_kn_zeitraum_doppelt',
        'Bis ' || to_char(fest, 'DD.MM.YYYY') || ' ist schon abgerechnet. Jeder Tag kommt hoechstens einmal in eine Abrechnung.',
        'Einen ersten Tag nach der letzten Abrechnung waehlen.');
    end if;
    if new.bis > heute then
      perform public.commons_kassa_halt('commons_kn_zukunft', 'Der letzte Tag liegt in der Zukunft.', 'Abgerechnet wird nur, was schon passiert ist.');
    end if;
    select count(*) into n_prog from public.commons_kn_programme where kassa = new.kassa and ab <= new.bis;
    if n_prog = 0 then
      if new.raum is not null or new.programm_cent <> 0 then
        perform public.commons_kassa_halt('commons_kn_kein_programm', 'In dieser Kasse zaehlt in dem Zeitraum kein Programm.', 'Die Kassa neu laden.');
      end if;
    else
      if new.raum is null or (new.raum->>'v') is distinct from '2' or jsonb_typeof(new.raum->'programme') is distinct from 'array'
         or jsonb_array_length(new.raum->'programme') <> n_prog then
        perform public.commons_kassa_halt('commons_kn_programm_passt_nicht', 'Die Programm-Zahlen passen nicht zur Kasse.', 'Die Kassa neu laden; die Zahlen werden neu geholt.');
      end if;
      for el in select value from jsonb_array_elements(new.raum->'programme') loop
        if (el->>'programm') = any (prog_da) or (el->>'ergebnis') is null or (el->>'stichtag') is distinct from new.bis::text
           or (el->>'von') is null or (el->>'von')::date < new.von
           or not exists (select 1 from public.commons_kn_programme where kassa = new.kassa and programm = el->>'programm' and ab <= new.bis and (el->>'von')::date >= ab) then
          perform public.commons_kassa_halt('commons_kn_programm_passt_nicht', 'Eine Programm-Zahl passt nicht zum Zeitraum.', 'Die Kassa neu laden; die Zahlen werden neu geholt.');
        end if;
        prog_da := prog_da || (el->>'programm');
        summe_prog := summe_prog + (el->>'ergebnis')::bigint;
      end loop;
      if summe_prog <> new.programm_cent then
        perform public.commons_kassa_halt('commons_kn_programm_passt_nicht', 'Die Summe der Programme stimmt nicht.', 'Die Kassa neu laden.');
      end if;
    end if;
    select coalesce(sum(cent), 0) into hand from public.commons_kn_buchungen where kassa = new.kassa and tag between new.von and new.bis;
    if hand <> new.hand_cent then
      perform public.commons_kassa_halt('commons_kn_hand_passt_nicht', 'Die Buchungen von Hand haben sich seit dem Rechnen geaendert.', 'Neu laden und noch einmal abrechnen.');
    end if;
    if new.auto then
      if not exists (select 1 from public.commons_kn_auto where kassa = new.kassa and aktiv) then
        perform public.commons_kassa_halt('commons_kn_auto_aus', 'Die monatliche Abrechnung ist nicht eingeschaltet.', 'Sie lässt sich in der Kassa einschalten.');
      end if;
      if new.bis <> (date_trunc('month', new.bis) + interval '1 month - 1 day')::date
         or new.bis >= date_trunc('month', heute)::date
         or date_trunc('month', new.von) <> date_trunc('month', new.bis) then
        perform public.commons_kassa_halt('commons_kn_auto_monat', 'Die monatliche Abrechnung deckt einen abgelaufenen Kalendermonat.', 'Von Hand abrechnen fuer andere Zeitraeume.');
      end if;
    end if;
  end if;
  select count(*), coalesce(sum(bp), 0) into n_anteile, summe_bp from public.commons_kn_anteile where kassa = new.kassa and bp > 0;
  if summe_bp <> 10000 then
    perform public.commons_kassa_halt('commons_kn_anteile_nicht_100', 'Die Anteile ergeben nicht 100 %.', 'Die Anteile in der Kassa einstellen.');
  end if;
  e := new.ergebnis;
  if (e->>'basis') is null or (e->>'basis')::bigint <> new.basis_cent
     or jsonb_typeof(e->'posten') is distinct from 'array' or jsonb_typeof(e->'personen') is distinct from 'array' then
    perform public.commons_kassa_halt('commons_kn_ergebnis_form', 'Das Ergebnis kam nicht in der vereinbarten Form an.', 'Neu laden und noch einmal abrechnen.');
  end if;
  select count(*) into n_posten from public.commons_kn_posten where kassa = new.kassa;
  if jsonb_array_length(e->'posten') <> n_posten then
    perform public.commons_kassa_halt('commons_kn_posten_passen_nicht', 'Die Posten haben sich seit dem Rechnen geaendert.', 'Neu laden und noch einmal abrechnen.');
  end if;
  frei := new.basis_cent;
  for p in select id, modus, bp, cent from public.commons_kn_posten where kassa = new.kassa and wann = 'vor' order by reihe, id loop
    if p.modus = 'prozent' then want := (new.basis_cent * p.bp) / 10000; else want := p.cent; end if;
    got := least(want, frei);
    frei := frei - got;
    c := null;
    for el in select value from jsonb_array_elements(e->'posten') loop
      if el->>'id' = p.id::text then c := (el->>'cent')::bigint; end if;
    end loop;
    if c is null or c <> got then
      perform public.commons_kassa_halt('commons_kn_posten_passen_nicht', 'Ein Posten ist falsch gerechnet.', 'Neu laden und noch einmal abrechnen.');
    end if;
  end loop;
  rest := frei;
  if jsonb_array_length(e->'personen') <> n_anteile then
    perform public.commons_kassa_halt('commons_kn_anteile_passen_nicht', 'Die Anteile haben sich seit dem Rechnen geaendert.', 'Neu laden und noch einmal abrechnen.');
  end if;
  for a in select person, bp from public.commons_kn_anteile where kassa = new.kassa and bp > 0 loop
    c := null; brutto := null;
    for el in select value from jsonb_array_elements(e->'personen') loop
      if el->>'person' = a.person::text and (el->>'bp')::integer = a.bp then c := (el->>'cent')::bigint; brutto := (el->>'brutto')::bigint; end if;
    end loop;
    if c is null or brutto is null or brutto < (rest * a.bp) / 10000 or brutto > (rest * a.bp) / 10000 + 1 then
      perform public.commons_kassa_halt('commons_kn_anteile_passen_nicht', 'Ein Anteil ist falsch gerechnet.', 'Neu laden und noch einmal abrechnen.');
    end if;
    netto := brutto;
    for p in select id, modus, bp, cent from public.commons_kn_posten where kassa = new.kassa and wann = 'nach' and (person is null or person = a.person) order by reihe, id loop
      if p.modus = 'prozent' then want := (brutto * p.bp) / 10000; else want := p.cent; end if;
      got := least(want, netto);
      netto := netto - got;
      nach := jsonb_set(nach, array[p.id::text], to_jsonb(coalesce((nach->>(p.id::text))::bigint, 0) + got));
    end loop;
    if c <> netto then
      perform public.commons_kassa_halt('commons_kn_anteile_passen_nicht', 'Ein Abzug nach dem Aufteilen ist falsch gerechnet.', 'Neu laden und noch einmal abrechnen.');
    end if;
    summe_brutto := summe_brutto + brutto;
    summe_netto := summe_netto + netto;
  end loop;
  for p in select id from public.commons_kn_posten where kassa = new.kassa and wann = 'nach' loop
    c := null;
    for el in select value from jsonb_array_elements(e->'posten') loop
      if el->>'id' = p.id::text then c := (el->>'cent')::bigint; end if;
    end loop;
    if c is null or c <> coalesce((nach->>(p.id::text))::bigint, 0) then
      perform public.commons_kassa_halt('commons_kn_posten_passen_nicht', 'Ein Posten ist falsch gerechnet.', 'Neu laden und noch einmal abrechnen.');
    end if;
  end loop;
  if summe_brutto <> rest or (e->>'rest') is distinct from '0' then
    perform public.commons_kassa_halt('commons_kn_summe', 'Die Summe geht nicht auf.', 'Neu laden und noch einmal abrechnen.');
  end if;
  return new;
end $$;
revoke all on function public.commons_kn_abrechnung_regeln() from public, anon, authenticated;
create or replace function public.commons_kn_abrechnung_fest()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'gilt' and new.status = 'verworfen' and new.verworfen_am is not null
       and (new.id, new.kassa, new.von, new.bis, new.raum, new.programm_cent, new.hand_cent, new.basis_cent, new.ergebnis, new.auto, new.erstellt_von, new.erstellt_am, new.art)
         is not distinct from
           (old.id, old.kassa, old.von, old.bis, old.raum, old.programm_cent, old.hand_cent, old.basis_cent, old.ergebnis, old.auto, old.erstellt_von, old.erstellt_am, old.art) then
      if exists (select 1 from public.commons_kn_abrechnungen where kassa = old.kassa and status = 'gilt' and art = 'zeitraum' and id <> old.id
                 and (case when old.art = 'zeitraum' then bis > old.bis else bis >= old.bis end)) then
        perform public.commons_kassa_halt('commons_kn_spaeter',
          'Auf dieser Abrechnung baut schon eine spaetere auf.', 'Zuerst die neuere verwerfen.');
      end if;
      return new;
    end if;
  end if;
  perform public.commons_kassa_halt('commons_kn_abrechnung_fest',
    'Eine Abrechnung wird nie geaendert und nie geloescht. Sie laesst sich nur verwerfen, wenn nichts Spaeteres darauf aufbaut.',
    'Verwerfen und neu abrechnen.');
  return null;
end $$;
revoke all on function public.commons_kn_abrechnung_fest() from public, anon, authenticated;
create or replace function public.commons_kn_abrechnung_danach()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.art = 'betrag' then
    if tg_op = 'INSERT' then
      insert into public.commons_kn_buchungen (kassa, tag, cent, text, von, abrechnung)
        values (new.kassa, new.bis, -new.basis_cent, 'Ausgezahlt (fester Betrag)', new.erstellt_von, new.id);
    elsif new.status = 'verworfen' then
      delete from public.commons_kn_buchungen where abrechnung = new.id;
    end if;
  end if;
  return null;
end $$;
revoke all on function public.commons_kn_abrechnung_danach() from public, anon, authenticated;
drop trigger if exists commons_kn_abrechnung_danach on public.commons_kn_abrechnungen;
create trigger commons_kn_abrechnung_danach
  after insert or update on public.commons_kn_abrechnungen
  for each row execute function public.commons_kn_abrechnung_danach();
create or replace function public.commons_kn_posten_setzen(p_kassa uuid, p_liste jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  el  jsonb;
  i   integer := 0;
  pid uuid;
begin
  if jsonb_typeof(p_liste) <> 'array' or jsonb_array_length(p_liste) > 30 then
    perform public.commons_kassa_halt('commons_kn_posten_form', 'Die Posten kamen nicht in der vereinbarten Form an.', 'Hoechstens 30 Posten. Neu laden und noch einmal speichern.');
  end if;
  delete from public.commons_kn_posten where kassa = p_kassa;
  for el in select value from jsonb_array_elements(p_liste) loop
    pid := nullif(el->>'person', '')::uuid;
    if pid is not null and not exists (select 1 from public.commons_kassa_mitglieder where kassa = p_kassa and person = pid and stand = 'dabei') then
      perform public.commons_kassa_halt('commons_kn_nicht_dabei', 'Ein Posten gilt fuer jemanden, der nicht in der Kassa ist.', 'Nur Mitglieder waehlen.');
    end if;
    insert into public.commons_kn_posten (kassa, reihe, name, art, modus, bp, cent, wann, person)
      values (p_kassa, i, el->>'name', el->>'art', el->>'modus',
        nullif(el->>'bp', '')::integer, nullif(el->>'cent', '')::bigint, coalesce(el->>'wann', 'vor'), pid);
    i := i + 1;
  end loop;
end $$;
revoke all on function public.commons_kn_posten_setzen(uuid, jsonb) from public, anon, authenticated;
create or replace function public.commons_kn_programme_setzen(p_kassa uuid, p_liste jsonb)
returns void
language plpgsql
set search_path = public
as $$
begin
  if jsonb_typeof(p_liste) <> 'array' or jsonb_array_length(p_liste) > 12 then
    perform public.commons_kassa_halt('commons_kn_programme_form', 'Die Programme kamen nicht in der vereinbarten Form an.', 'Neu laden und noch einmal speichern.');
  end if;
  delete from public.commons_kn_programme where kassa = p_kassa;
  insert into public.commons_kn_programme (kassa, programm, ab)
    select p_kassa, value->>'programm', (value->>'ab')::date from jsonb_array_elements(p_liste);
end $$;
revoke all on function public.commons_kn_programme_setzen(uuid, jsonb) from public, anon, authenticated;
