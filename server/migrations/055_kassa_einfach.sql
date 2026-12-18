

create table if not exists public.commons_kn_anteile (
  kassa  uuid not null references public.commons_kassen(id) on delete restrict,
  person uuid not null references public.commons_profiles(id) on delete cascade,
  bp     integer not null check (bp between 0 and 10000),
  primary key (kassa, person)
);

create table if not exists public.commons_kn_posten (
  id     uuid primary key default gen_random_uuid(),
  kassa  uuid not null references public.commons_kassen(id) on delete restrict,
  reihe  smallint not null default 0 check (reihe between 0 and 100),
  name   text not null check (char_length(name) between 1 and 40
           and name !~ '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]'),
  art    text not null check (art in ('ausgabe', 'steuer', 'extern', 'sonst')),
  modus  text not null check (modus in ('prozent', 'betrag')),
  bp     integer check (bp between 1 and 10000),
  cent   bigint check (cent between 1 and 10000000000),
  constraint commons_kn_posten_wert check (
    (modus = 'prozent' and bp is not null and cent is null)
    or (modus = 'betrag' and cent is not null and bp is null))
);

create table if not exists public.commons_kn_buchungen (
  id      uuid primary key default gen_random_uuid(),
  kassa   uuid not null references public.commons_kassen(id) on delete restrict,
  tag     date not null,
  cent    bigint not null check (cent <> 0 and cent between -10000000000 and 10000000000),
  text    text not null default '' check (char_length(text) <= 80
            and text !~ '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]'),
  von     uuid references public.commons_profiles(id) on delete set null,
  am      timestamptz not null default now()
);

create table if not exists public.commons_kn_abrechnungen (
  id            uuid primary key default gen_random_uuid(),
  kassa         uuid not null references public.commons_kassen(id) on delete restrict,
  von           date not null,
  bis           date not null,
  raum          jsonb check (raum is null or (jsonb_typeof(raum) = 'object' and pg_column_size(raum) <= 65536)),
  programm_cent bigint not null default 0 check (programm_cent between -10000000000 and 10000000000),
  hand_cent     bigint not null default 0 check (hand_cent between -20000000000 and 20000000000),
  basis_cent    bigint not null check (basis_cent between 1 and 20000000000),
  ergebnis      jsonb not null check (jsonb_typeof(ergebnis) = 'object' and pg_column_size(ergebnis) <= 65536),
  auto          boolean not null default false,
  status        text not null default 'gilt' check (status in ('gilt', 'verworfen')),
  erstellt_von  uuid references public.commons_profiles(id) on delete set null,
  erstellt_am   timestamptz not null default now(),
  verworfen_am  timestamptz,
  constraint commons_kn_abrechnungen_zeitraum check (bis >= von and bis - von <= 400),
  constraint commons_kn_abrechnungen_verworfen check ((status = 'verworfen') = (verworfen_am is not null)),
  constraint commons_kn_abrechnungen_basis check (basis_cent = programm_cent + hand_cent)
);

create table if not exists public.commons_kn_auto (
  kassa         uuid primary key references public.commons_kassen(id) on delete restrict,
  aktiv         boolean not null default false,
  geaendert_von uuid references public.commons_profiles(id) on delete set null,
  geaendert_am  timestamptz not null default now()
);

create index if not exists commons_kn_posten_kassa on public.commons_kn_posten (kassa);
create index if not exists commons_kn_buchungen_kassa_tag on public.commons_kn_buchungen (kassa, tag);
create index if not exists commons_kn_abrechnungen_kassa_bis on public.commons_kn_abrechnungen (kassa, bis);
create index if not exists commons_kn_anteile_person on public.commons_kn_anteile (person);
create index if not exists commons_kn_buchungen_von on public.commons_kn_buchungen (von);
create index if not exists commons_kn_abrechnungen_erstellt_von on public.commons_kn_abrechnungen (erstellt_von);

alter table public.commons_kn_anteile enable row level security;
alter table public.commons_kn_posten enable row level security;
alter table public.commons_kn_buchungen enable row level security;
alter table public.commons_kn_abrechnungen enable row level security;
alter table public.commons_kn_auto enable row level security;
revoke all on table public.commons_kn_anteile from anon, authenticated;
revoke all on table public.commons_kn_posten from anon, authenticated;
revoke all on table public.commons_kn_buchungen from anon, authenticated;
revoke all on table public.commons_kn_abrechnungen from anon, authenticated;
revoke all on table public.commons_kn_auto from anon, authenticated;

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
  select max(bis) into fest from public.commons_kn_abrechnungen where kassa = k and status = 'gilt';
  if fest is not null and t <= fest then
    perform public.commons_kassa_halt('commons_kn_tag_abgerechnet',
      'Bis ' || to_char(fest, 'DD.MM.YYYY') || ' ist schon abgerechnet. Eine Buchung fuer einen solchen Tag wuerde nie gezaehlt.',
      'Die Buchung auf einen Tag nach der letzten Abrechnung legen.');
  end if;
  if tg_op = 'UPDATE' then
    if old.kassa <> new.kassa then
      perform public.commons_kassa_halt('commons_kn_buchung_fest', 'Eine Buchung wechselt nicht die Kassa.', 'Neu anlegen.');
    end if;
    if fest is not null and old.tag <= fest then
      perform public.commons_kassa_halt('commons_kn_tag_abgerechnet', 'Diese Buchung ist schon abgerechnet.', 'Sie bleibt, wie sie ist.');
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.commons_kn_buchung_regeln() from public, anon, authenticated;
drop trigger if exists commons_kn_buchung_regeln on public.commons_kn_buchungen;
create trigger commons_kn_buchung_regeln
  before insert or update or delete on public.commons_kn_buchungen
  for each row execute function public.commons_kn_buchung_regeln();

create or replace function public.commons_kn_abrechnung_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  kz         record;
  fest       date;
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
  summe_pers bigint := 0;
  n_posten   integer;
  el         jsonb;
  c          bigint;
  grund      date;
begin
  if new.status <> 'gilt' or new.verworfen_am is not null then
    perform public.commons_kassa_halt('commons_kn_neu_gilt', 'Eine neue Abrechnung gilt.', 'Verworfen wird nur eine bestehende.');
  end if;
  select id, programm, archiviert_am into kz from public.commons_kassen where id = new.kassa;
  if not found then
    perform public.commons_kassa_halt('commons_kn_keine_kassa', 'Diese Kassa gibt es nicht.', 'Die Kassa neu laden.');
  end if;
  if kz.archiviert_am is not null then
    perform public.commons_kassa_halt('commons_kn_archiviert', 'Die Kassa ist archiviert.', 'Sie rechnet nicht mehr ab.');
  end if;
  select max(bis) into fest from public.commons_kn_abrechnungen where kassa = new.kassa and status = 'gilt';
  if fest is not null and new.von <= fest then
    perform public.commons_kassa_halt('commons_kn_zeitraum_doppelt',
      'Bis ' || to_char(fest, 'DD.MM.YYYY') || ' ist schon abgerechnet. Jeder Tag kommt hoechstens einmal in eine Abrechnung.',
      'Einen ersten Tag nach der letzten Abrechnung waehlen.');
  end if;
  if new.bis > (now() at time zone 'Europe/Vienna')::date then
    perform public.commons_kassa_halt('commons_kn_zukunft', 'Der letzte Tag liegt in der Zukunft.', 'Abgerechnet wird nur, was schon passiert ist.');
  end if;

  if kz.programm is not null then
    if new.raum is null or new.raum->>'von' is distinct from new.von::text or new.raum->>'stichtag' is distinct from new.bis::text
       or (new.raum->>'ergebnis') is null or (new.raum->>'ergebnis')::bigint <> new.programm_cent then
      perform public.commons_kassa_halt('commons_kn_programm_passt_nicht',
        'Die Programm-Zahl passt nicht zum Zeitraum.', 'Die Kassa neu laden; die Zahlen werden neu geholt.');
    end if;
  elsif new.raum is not null or new.programm_cent <> 0 then
    perform public.commons_kassa_halt('commons_kn_kein_programm', 'Diese Kassa gehoert zu keinem Programm.', 'Nur Buchungen von Hand zaehlen.');
  end if;

  select coalesce(sum(cent), 0) into hand from public.commons_kn_buchungen where kassa = new.kassa and tag between new.von and new.bis;
  if hand <> new.hand_cent then
    perform public.commons_kassa_halt('commons_kn_hand_passt_nicht', 'Die Buchungen von Hand haben sich seit dem Rechnen geaendert.', 'Neu laden und noch einmal abrechnen.');
  end if;

  if new.auto then
    if not exists (select 1 from public.commons_kn_auto where kassa = new.kassa and aktiv) then
      perform public.commons_kassa_halt('commons_kn_auto_aus', 'Die monatliche Abrechnung ist nicht eingeschaltet.', 'Sie l\u00e4sst sich in der Kassa einschalten.');
    end if;
    if new.bis <> (date_trunc('month', new.bis) + interval '1 month - 1 day')::date
       or new.bis >= date_trunc('month', (now() at time zone 'Europe/Vienna')::date)::date
       or date_trunc('month', new.von) <> date_trunc('month', new.bis) then
      perform public.commons_kassa_halt('commons_kn_auto_monat', 'Die monatliche Abrechnung deckt einen abgelaufenen Kalendermonat.', 'Von Hand abrechnen fuer andere Zeitraeume.');
    end if;
  end if;

  select count(*), coalesce(sum(bp), 0) into n_anteile, summe_bp from public.commons_kn_anteile where kassa = new.kassa and bp > 0;
  if summe_bp <> 10000 then
    perform public.commons_kassa_halt('commons_kn_anteile_nicht_100', 'Die Anteile ergeben nicht 100 %.', 'Die Anteile in der Kassa einstellen.');
  end if;
  e := new.ergebnis;
  if (e->>'basis') is null or (e->>'basis')::bigint <> new.basis_cent
     or jsonb_typeof(e->'posten') <> 'array' or jsonb_typeof(e->'personen') <> 'array' then
    perform public.commons_kassa_halt('commons_kn_ergebnis_form', 'Das Ergebnis kam nicht in der vereinbarten Form an.', 'Neu laden und noch einmal abrechnen.');
  end if;

  select count(*) into n_posten from public.commons_kn_posten where kassa = new.kassa;
  if jsonb_array_length(e->'posten') <> n_posten then
    perform public.commons_kassa_halt('commons_kn_posten_passen_nicht', 'Die Posten haben sich seit dem Rechnen geaendert.', 'Neu laden und noch einmal abrechnen.');
  end if;
  frei := new.basis_cent;
  for p in select id, modus, bp, cent from public.commons_kn_posten where kassa = new.kassa order by reihe, id loop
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
    c := null;
    for el in select value from jsonb_array_elements(e->'personen') loop
      if el->>'person' = a.person::text and (el->>'bp')::integer = a.bp then c := (el->>'cent')::bigint; end if;
    end loop;
    if c is null or c < (rest * a.bp) / 10000 or c > (rest * a.bp) / 10000 + 1 then
      perform public.commons_kassa_halt('commons_kn_anteile_passen_nicht', 'Ein Anteil ist falsch gerechnet.', 'Neu laden und noch einmal abrechnen.');
    end if;
    summe_pers := summe_pers + c;
  end loop;
  if summe_pers <> rest or (e->>'rest') is distinct from '0' then
    perform public.commons_kassa_halt('commons_kn_summe', 'Die Summe geht nicht auf.', 'Neu laden und noch einmal abrechnen.');
  end if;
  return new;
end $$;
revoke all on function public.commons_kn_abrechnung_regeln() from public, anon, authenticated;
drop trigger if exists commons_kn_abrechnung_regeln on public.commons_kn_abrechnungen;
create trigger commons_kn_abrechnung_regeln
  before insert on public.commons_kn_abrechnungen
  for each row execute function public.commons_kn_abrechnung_regeln();

create or replace function public.commons_kn_abrechnung_fest()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'gilt' and new.status = 'verworfen' and new.verworfen_am is not null
       and (new.id, new.kassa, new.von, new.bis, new.raum, new.programm_cent, new.hand_cent, new.basis_cent, new.ergebnis, new.auto, new.erstellt_von, new.erstellt_am)
         is not distinct from
           (old.id, old.kassa, old.von, old.bis, old.raum, old.programm_cent, old.hand_cent, old.basis_cent, old.ergebnis, old.auto, old.erstellt_von, old.erstellt_am) then
      if exists (select 1 from public.commons_kn_abrechnungen where kassa = old.kassa and status = 'gilt' and bis > old.bis) then
        perform public.commons_kassa_halt('commons_kn_spaeter',
          'Auf dieser Abrechnung baut schon eine spaetere auf.', 'Nur die neueste Abrechnung laesst sich verwerfen.');
      end if;
      return new;
    end if;
  end if;
  perform public.commons_kassa_halt('commons_kn_abrechnung_fest',
    'Eine Abrechnung wird nie geaendert und nie geloescht. Sie laesst sich nur verwerfen, wenn sie die neueste ist.',
    'Verwerfen und neu abrechnen.');
  return null;
end $$;
revoke all on function public.commons_kn_abrechnung_fest() from public, anon, authenticated;
drop trigger if exists commons_kn_abrechnung_fest on public.commons_kn_abrechnungen;
create trigger commons_kn_abrechnung_fest
  before update or delete on public.commons_kn_abrechnungen
  for each row execute function public.commons_kn_abrechnung_fest();
drop trigger if exists commons_kn_abrechnung_nie_leeren on public.commons_kn_abrechnungen;
create trigger commons_kn_abrechnung_nie_leeren
  before truncate on public.commons_kn_abrechnungen
  for each statement execute function public.commons_kn_abrechnung_fest();

create or replace function public.commons_kn_anteile_setzen(p_kassa uuid, p_liste jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  el    jsonb;
  summe integer := 0;
  n     integer := 0;
  pid   uuid;
  b     integer;
begin
  if jsonb_typeof(p_liste) <> 'array' or jsonb_array_length(p_liste) not between 1 and 100 then
    perform public.commons_kassa_halt('commons_kn_anteile_form', 'Die Anteile kamen nicht in der vereinbarten Form an.', 'Neu laden und noch einmal speichern.');
  end if;
  for el in select value from jsonb_array_elements(p_liste) loop
    pid := (el->>'person')::uuid;
    b := (el->>'bp')::integer;
    if b is null or b < 0 or b > 10000 then
      perform public.commons_kassa_halt('commons_kn_anteile_form', 'Ein Anteil liegt nicht zwischen 0 und 100 %.', 'Die Prozent pruefen.');
    end if;
    if not exists (select 1 from public.commons_kassa_mitglieder where kassa = p_kassa and person = pid and stand = 'dabei') then
      perform public.commons_kassa_halt('commons_kn_nicht_dabei', 'Ein Anteil gehoert jemandem, der nicht in der Kassa ist.', 'Nur Mitglieder bekommen einen Anteil.');
    end if;
    summe := summe + b;
    n := n + 1;
  end loop;
  if summe <> 10000 then
    perform public.commons_kassa_halt('commons_kn_anteile_nicht_100', 'Die Anteile ergeben nicht 100 %.', 'Die Prozent so aendern, dass sie zusammen 100 ergeben.');
  end if;
  if (select count(distinct (value->>'person')) from jsonb_array_elements(p_liste)) <> n then
    perform public.commons_kassa_halt('commons_kn_anteile_form', 'Eine Person steht doppelt in den Anteilen.', 'Jede Person einmal.');
  end if;
  delete from public.commons_kn_anteile where kassa = p_kassa;
  insert into public.commons_kn_anteile (kassa, person, bp)
    select p_kassa, (value->>'person')::uuid, (value->>'bp')::integer from jsonb_array_elements(p_liste);
end $$;
revoke all on function public.commons_kn_anteile_setzen(uuid, jsonb) from public, anon, authenticated;

create or replace function public.commons_kn_posten_setzen(p_kassa uuid, p_liste jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  el jsonb;
  i  integer := 0;
begin
  if jsonb_typeof(p_liste) <> 'array' or jsonb_array_length(p_liste) > 30 then
    perform public.commons_kassa_halt('commons_kn_posten_form', 'Die Posten kamen nicht in der vereinbarten Form an.', 'Hoechstens 30 Posten. Neu laden und noch einmal speichern.');
  end if;
  delete from public.commons_kn_posten where kassa = p_kassa;
  for el in select value from jsonb_array_elements(p_liste) loop
    insert into public.commons_kn_posten (kassa, reihe, name, art, modus, bp, cent)
      values (p_kassa, i, el->>'name', el->>'art', el->>'modus',
        nullif(el->>'bp', '')::integer, nullif(el->>'cent', '')::bigint);
    i := i + 1;
  end loop;
end $$;
revoke all on function public.commons_kn_posten_setzen(uuid, jsonb) from public, anon, authenticated;
