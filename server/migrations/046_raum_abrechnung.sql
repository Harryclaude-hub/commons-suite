

alter table public.commons_kassen add column if not exists verlust_vortragen boolean not null default false;

alter table public.commons_kassen alter column verlust_vortragen set default false;
alter table public.commons_kassen add column if not exists zeitraum_ab date;
alter table public.commons_kassen drop constraint if exists commons_kassen_zeitraum_ab_form;
alter table public.commons_kassen
  add constraint commons_kassen_zeitraum_ab_form check (zeitraum_ab is null or zeitraum_ab >= date '2020-01-01');

alter table public.commons_kassa_abrechnungen add column if not exists stichtag date;
alter table public.commons_kassa_abrechnungen add column if not exists raum jsonb;
alter table public.commons_kassa_abrechnungen drop constraint if exists commons_kassa_abrechnungen_raum_form;
alter table public.commons_kassa_abrechnungen
  add constraint commons_kassa_abrechnungen_raum_form check (
    (raum is null) = (stichtag is null)
    and (raum is null or (jsonb_typeof(raum) = 'object' and pg_column_size(raum) <= 65536)));

alter table public.commons_kassa_abrechnungen add column if not exists zeitraum_von date;
alter table public.commons_kassa_abrechnungen add column if not exists zeitraum_bis date;
alter table public.commons_kassa_abrechnungen drop constraint if exists commons_kassa_abrechnungen_zeitraum_form;
alter table public.commons_kassa_abrechnungen
  add constraint commons_kassa_abrechnungen_zeitraum_form check (
    (zeitraum_von is null) = (zeitraum_bis is null)
    and (zeitraum_von is null or (zeitraum_von >= date '2020-01-01' and zeitraum_von <= zeitraum_bis and zeitraum_bis - zeitraum_von <= 399))
    and (raum is null or (zeitraum_von is not null and zeitraum_bis = stichtag)));

do $$
declare
  r record;
  v_spalte smallint;
begin
  select attnum into v_spalte from pg_attribute
   where attrelid = 'public.commons_kassa_fassungen'::regclass and attname = 'einnahmen_cent' and not attisdropped;
  if exists (select 1 from pg_constraint c
              where c.conrelid = 'public.commons_kassa_fassungen'::regclass and c.contype = 'c'
                and c.conname = 'commons_kassa_fassungen_einnahmen_cent_check' and c.conkey = array[v_spalte]
                and pg_get_constraintdef(c.oid) like '%>= 0)%') then
    return;
  end if;
  for r in select c.conname from pg_constraint c
            where c.conrelid = 'public.commons_kassa_fassungen'::regclass and c.contype = 'c' and c.conkey = array[v_spalte] loop
    execute format('alter table public.commons_kassa_fassungen drop constraint %I', r.conname);
  end loop;
  alter table public.commons_kassa_fassungen
    add constraint commons_kassa_fassungen_einnahmen_cent_check check (einnahmen_cent between 0 and 10000000000);
end
$$;

alter table public.commons_kassen add column if not exists raum_stand jsonb;
alter table public.commons_kassen add column if not exists raum_stand_am timestamptz;
alter table public.commons_kassen add column if not exists raum_stand_von uuid references public.commons_profiles(id) on delete set null;
alter table public.commons_kassen drop constraint if exists commons_kassen_raum_stand_form;
alter table public.commons_kassen
  add constraint commons_kassen_raum_stand_form check (
    (raum_stand is null) = (raum_stand_am is null)
    and (raum_stand_von is null or raum_stand is not null)
    and (raum_stand is null or (programm is not null and jsonb_typeof(raum_stand) = 'object' and pg_column_size(raum_stand) <= 65536)));
alter table public.commons_kassa_mitglieder add column if not exists ohne_anteil boolean not null default false;
create index if not exists commons_kassen_raum_stand_von_idx on public.commons_kassen (raum_stand_von) where raum_stand_von is not null;

create unique index if not exists commons_kassa_raum_stichtag_einmal
  on public.commons_kassa_abrechnungen (kassa, stichtag)
  where raum is not null and status <> 'verworfen';

create or replace function public.commons_kassa_raum_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  c_tag constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
  c_kennung constant text := '^[A-Za-z0-9._:-]{1,80}$';
  c_schluessel constant text := '^[A-Za-z0-9_-]{1,40}$';
  c_ganz constant text := '^-?[0-9]{1,11}$';
  c_felder constant text[] := array['v', 'quelle', 'programm', 'liste', 'filter', 'basis', 'von', 'stichtag', 'mitnehmen', 'vortragen',
    'ergebnis', 'ausgewertet', 'ausgewertet_ergebnis', 'nachgeholt', 'nachgeholt_ergebnis', 'nachtrag', 'nachtrag_ergebnis', 'mitgenommen', 'mitgenommen_betrag',
    'weg', 'weg_betrag', 'offen', 'offen_betrag', 'unklar', 'vortrag_vorher', 'vortrag_nachher', 'einnahmen', 'offene'];
  c_form constant text := 'Der Schnappschuss der Abrechnung kam nicht in der vereinbarten Form an. Angelegt wurde nichts.';
  c_neu_laden constant text := 'Die Seite neu laden und noch einmal abrechnen; bleibt es, Claude Bescheid geben.';
  r jsonb := new.raum;
  k public.commons_kassen%rowtype;
  b public.commons_kassa_abrechnungen%rowtype;
  v_von date;
  v_min date;
  v_heute date;
  v_vorher jsonb := '[]'::jsonb;
  n record;
  v_zahl bigint;
  v_n integer;
  v_neu_m integer;
  v_neu_m_e numeric;
  v_fehlen integer;
  v_fehlen_m integer;
  v_weg_m numeric;
  v_offen_e numeric;
  v_vv bigint;
  v_v bigint;
  v_ein bigint;
  v_nach bigint;
  e jsonb;
begin
  if tg_op = 'UPDATE' then
    if new.zeitraum_von is distinct from old.zeitraum_von or new.zeitraum_bis is distinct from old.zeitraum_bis then
      perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
        'Der Zeitraum einer Abrechnung steht ab dem Anlegen fest; sonst unterschriebe man fuer etwas anderes.',
        'Eine neue Abrechnung anlegen.');
    end if;
    if new.raum is distinct from old.raum or new.stichtag is distinct from old.stichtag then
      perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
        'Der Schnappschuss einer Raum-Abrechnung ist der Nachweis, womit gerechnet wurde. Er wird nie geaendert.',
        'Eine neue Abrechnung anlegen.');
    end if;
    if old.raum is not null and (new.monat <> old.monat or new.titel <> old.titel) then
      perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
        'Monat und Titel einer Raum-Abrechnung folgen aus ihrem Stichtag und aendern sich nie.', 'Nichts; das ist ein Fehler im Code.');
    end if;
    if old.raum is not null and new.status = 'verworfen' and old.status <> 'verworfen'
       and exists (select 1 from public.commons_kassa_abrechnungen x
                    where x.kassa = old.kassa and x.id <> old.id and x.raum is not null and x.status <> 'verworfen'
                      and x.stichtag > old.stichtag) then
      perform public.commons_kassa_halt('commons_raum_spaeter',
        'Auf dieser Abrechnung baut schon eine spaetere auf. Verworfen zaehlten Buchungen doppelt oder gar nicht.',
        'Diese Abrechnung bei Bedarf wieder oeffnen und neu aufteilen.');
    end if;
    return new;
  end if;

  if r is null then
    if new.stichtag is not null then
      perform public.commons_kassa_halt('commons_raum_form', c_form || ' Ein Stichtag ohne Schnappschuss.', c_neu_laden);
    end if;
    return new;
  end if;

  select * into k from public.commons_kassen where id = new.kassa for update;
  if not found or k.programm is null then
    perform public.commons_kassa_halt('commons_raum_kein_raum',
      'Mit Programm-Daten rechnen nur die Raeume eines Programms.', 'Eine Abrechnung mit eigener Einnahme anlegen.');
  end if;
  if new.erstellt_von is null or not exists (select 1 from public.commons_kassa_mitglieder m
       where m.kassa = new.kassa and m.person = new.erstellt_von and m.rolle = 'inhaber' and m.stand = 'dabei') then
    perform public.commons_kassa_halt('commons_raum_nur_inhaber',
      'Mit den Programm-Daten rechnet nur der Inhaber; es sind seine Daten.', 'Den Inhaber bitten abzurechnen.');
  end if;
  if jsonb_typeof(r) <> 'object'
     or exists (select 1 from jsonb_object_keys(r) x where x <> all (c_felder))
     or (select count(*) from jsonb_object_keys(r)) <> array_length(c_felder, 1) then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Felder fehlen oder sind unbekannt.', c_neu_laden);
  end if;
  if r->'v' is distinct from '1'::jsonb or r->>'quelle' is distinct from new.erstellt_von::text
     or r->>'programm' is distinct from k.programm then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Fassung, Quelle oder Programm stimmen nicht.', c_neu_laden);
  end if;
  if exists (select 1 from public.commons_kassa_abrechnungen x
              where x.kassa = new.kassa and x.raum is not null and x.status in ('entwurf', 'zur_unterschrift')) then
    perform public.commons_kassa_halt('commons_raum_offen',
      'Eine Abrechnung dieses Raums ist noch offen. Der naechste Zeitraum beginnt erst nach ihr.',
      'Die offene Abrechnung abschliessen oder verwerfen.');
  end if;

  select * into b from public.commons_kassa_abrechnungen x
   where x.kassa = new.kassa and x.raum is not null and x.status <> 'verworfen'
   order by x.stichtag desc limit 1;
  v_min := case when b.id is not null then b.stichtag + 1
                else coalesce(k.zeitraum_ab, (k.erstellt_am at time zone 'Europe/Vienna')::date) end;
  v_heute := (now() at time zone 'Europe/Vienna')::date;
  if r->>'basis' is distinct from b.id::text then
    perform public.commons_kassa_halt('commons_raum_basis',
      'Die vorige Abrechnung passt nicht zum Stand der Datenbank. Gerechnet wurde mit einem alten Stand.', 'Die Kassa neu laden.');
  end if;
  if jsonb_typeof(r->'von') is distinct from 'string' or (r->>'von') !~ c_tag then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Der erste Tag fehlt.', c_neu_laden);
  end if;
  v_von := (r->>'von')::date;
  if new.stichtag is null or jsonb_typeof(r->'stichtag') is distinct from 'string' or r->>'stichtag' is distinct from new.stichtag::text then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Der Stichtag fehlt.', c_neu_laden);
  end if;
  if v_von < v_min then
    perform public.commons_kassa_halt('commons_raum_zeitraum',
      'Der Zeitraum beginnt vor dem Tag nach der letzten Abrechnung (' || to_char(v_min, 'DD.MM.YYYY') || '). Ein Tag zaehlte doppelt.',
      'Die Kassa neu laden und den Zeitraum ab dem ' || to_char(v_min, 'DD.MM.YYYY') || ' waehlen.');
  end if;
  if new.stichtag < v_von or new.stichtag > v_heute then
    perform public.commons_kassa_halt('commons_raum_stichtag',
      'Der Stichtag liegt in der Zukunft oder vor dem Beginn des Zeitraums.', 'Einen Tag von ' || to_char(v_von, 'DD.MM.YYYY') || ' bis heute waehlen.');
  end if;
  if new.stichtag - v_von > 399 then
    perform public.commons_kassa_halt('commons_raum_zeitraum', 'Der Zeitraum ist laenger als 400 Tage.', 'Oefter abrechnen.');
  end if;
  new.monat := to_char(new.stichtag, 'YYYY-MM');
  new.zeitraum_von := v_von;
  new.zeitraum_bis := new.stichtag;
  new.titel := case when v_von = new.stichtag then to_char(new.stichtag, 'DD.MM.YYYY')
                    when extract(year from v_von) = extract(year from new.stichtag) then to_char(v_von, 'DD.MM.') || '-' || to_char(new.stichtag, 'DD.MM.YYYY')
                    else to_char(v_von, 'DD.MM.YYYY') || '-' || to_char(new.stichtag, 'DD.MM.YYYY') end;

  if jsonb_typeof(r->'mitnehmen') is distinct from 'boolean' or jsonb_typeof(r->'vortragen') is distinct from 'boolean'
     or (r->>'vortragen')::boolean <> k.verlust_vortragen then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Mitnehmen oder Vortragen stimmt nicht.', c_neu_laden);
  end if;
  if jsonb_typeof(r->'liste') is distinct from 'string' or (r->>'liste') !~ c_schluessel
     or jsonb_typeof(r->'filter') is distinct from 'object' then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Liste oder Ausschnitt fehlt.', c_neu_laden);
  end if;
  if (select count(*) from jsonb_each(r->'filter')) > 4
     or exists (select 1 from jsonb_each(r->'filter') f
                 where f.key !~ c_schluessel or jsonb_typeof(f.value) <> 'string' or char_length(f.value #>> '{}') > 80) then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Der Ausschnitt ist unlesbar.', c_neu_laden);
  end if;

  for n in select * from (values
      ('ergebnis', -10000000000::bigint, 10000000000::bigint), ('ausgewertet', 0, 1000000), ('ausgewertet_ergebnis', -10000000000, 10000000000),
      ('nachgeholt', 0, 300), ('nachgeholt_ergebnis', -10000000000, 10000000000), ('nachtrag', 0, 300),
      ('nachtrag_ergebnis', -10000000000, 10000000000), ('mitgenommen', 0, 300),
      ('mitgenommen_betrag', 0, 10000000000), ('weg', 0, 300), ('weg_betrag', 0, 10000000000), ('offen', 0, 300),
      ('offen_betrag', 0, 3000000000000), ('unklar', 0, 1000000), ('vortrag_vorher', -10000000000, 0),
      ('vortrag_nachher', -10000000000, 0), ('einnahmen', 0, 10000000000)) as t(feld, min, max) loop
    if jsonb_typeof(r->n.feld) is distinct from 'number' or (r->>n.feld) !~ (case when n.feld = 'offen_betrag' then '^[0-9]{1,13}$' else c_ganz end) then
      perform public.commons_kassa_halt('commons_raum_betrag', 'Ein Betrag oder eine Anzahl im Schnappschuss ist keine ganze Zahl (' || n.feld || ').', c_neu_laden);
    end if;
    v_zahl := (r->>n.feld)::bigint;
    if v_zahl < n.min or v_zahl > n.max then
      perform public.commons_kassa_halt('commons_raum_betrag', 'Ein Betrag oder eine Anzahl im Schnappschuss liegt ausserhalb der Grenzen (' || n.feld || ').', c_neu_laden);
    end if;
  end loop;

  if jsonb_typeof(r->'offene') is distinct from 'array' or jsonb_array_length(r->'offene') > 300 then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Die offenen Buchungen sind keine Liste oder zu viele.', c_neu_laden);
  end if;
  for e in select x from jsonb_array_elements(r->'offene') x loop
    if jsonb_typeof(e) <> 'object' or exists (select 1 from jsonb_object_keys(e) y where y not in ('k', 't', 'e', 'm'))
       or (select count(*) from jsonb_object_keys(e)) <> 4
       or jsonb_typeof(e->'k') <> 'string' or (e->>'k') !~ c_kennung
       or jsonb_typeof(e->'t') <> 'string' or (e->>'t') !~ c_tag
       or jsonb_typeof(e->'e') <> 'number' or (e->>'e') !~ '^[0-9]{1,11}$'
       or jsonb_typeof(e->'m') <> 'boolean' then
      perform public.commons_kassa_halt('commons_raum_form', c_form || ' Eine offene Buchung ist unlesbar.', c_neu_laden);
    end if;
    if (e->>'e')::bigint > 10000000000 or (e->>'t')::date > new.stichtag or ((e->>'m')::boolean and (e->>'e')::bigint < 1) then
      perform public.commons_kassa_halt('commons_raum_form', c_form || ' Eine offene Buchung hat einen ungueltigen Tag oder Betrag.', c_neu_laden);
    end if;
  end loop;
  if (select count(distinct x->>'k') from jsonb_array_elements(r->'offene') x) <> jsonb_array_length(r->'offene') then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Eine offene Buchung steht zweimal da.', c_neu_laden);
  end if;

  if b.id is not null and b.raum->>'quelle' = new.erstellt_von::text then
    v_vorher := coalesce(b.raum->'offene', '[]'::jsonb);
    if r->'liste' is distinct from b.raum->'liste' or r->'filter' is distinct from coalesce(b.raum->'filter', '{}'::jsonb) then
      perform public.commons_kassa_halt('commons_raum_basis',
        'Liste oder Ausschnitt passen nicht zur vorigen Abrechnung; offene Buchungen werden im selben Bestand weiter verfolgt.', 'Die Kassa neu laden.');
    end if;
  end if;
  if exists (select 1 from jsonb_array_elements(r->'offene') o join jsonb_array_elements(v_vorher) p on p->>'k' = o->>'k'
              where (p->>'m')::boolean and (not (o->>'m')::boolean or (o->>'e')::bigint <> (p->>'e')::bigint)) then
    perform public.commons_kassa_halt('commons_raum_doppelt',
      'Eine schon mitgenommene Buchung wurde anders gezaehlt. Ihr Betrag bleibt mitgezaehlt, bis sie ausgewertet ist.', c_neu_laden);
  end if;
  if exists (select 1 from jsonb_array_elements(r->'offene') o
              where (o->>'t')::date < v_von and not exists (select 1 from jsonb_array_elements(v_vorher) p where p->>'k' = o->>'k')) then
    perform public.commons_kassa_halt('commons_raum_doppelt',
      'Eine Buchung aus einem schon abgerechneten Zeitraum ist neu dabei.', c_neu_laden);
  end if;
  select count(*), coalesce(sum((o->>'e')::bigint), 0) into v_neu_m, v_neu_m_e
    from jsonb_array_elements(r->'offene') o
   where (o->>'m')::boolean
     and not exists (select 1 from jsonb_array_elements(v_vorher) p where p->>'k' = o->>'k' and (p->>'m')::boolean);
  if (not (r->>'mitnehmen')::boolean and v_neu_m > 0)
     or v_neu_m <> (r->>'mitgenommen')::integer or v_neu_m_e <> (r->>'mitgenommen_betrag')::bigint then
    perform public.commons_kassa_halt('commons_raum_summe',
      'Die neu mitgenommenen Buchungen passen nicht zu Anzahl und Betrag im Schnappschuss.', c_neu_laden);
  end if;
  select count(*), count(*) filter (where (p->>'m')::boolean), coalesce(sum((p->>'e')::bigint) filter (where (p->>'m')::boolean), 0)
    into v_fehlen, v_fehlen_m, v_weg_m
    from jsonb_array_elements(v_vorher) p
   where not exists (select 1 from jsonb_array_elements(r->'offene') o where o->>'k' = p->>'k');
  if (r->>'nachgeholt')::integer + (r->>'nachtrag')::integer + (r->>'weg')::integer <> v_fehlen
     or (r->>'nachtrag')::integer > v_fehlen_m or (r->>'nachgeholt')::integer > v_fehlen - v_fehlen_m
     or (r->>'weg_betrag')::bigint > v_weg_m then
    perform public.commons_kassa_halt('commons_raum_summe',
      'Die frueher offenen Buchungen gehen nicht auf: jede ist jetzt ausgewertet, weiter offen oder nicht mehr da, genau einmal.', c_neu_laden);
  end if;
  if (r->>'ergebnis')::bigint <> (r->>'ausgewertet_ergebnis')::bigint + (r->>'nachgeholt_ergebnis')::bigint + (r->>'nachtrag_ergebnis')::bigint
                                 + (r->>'mitgenommen_betrag')::bigint - (r->>'weg_betrag')::bigint then
    perform public.commons_kassa_halt('commons_raum_summe', 'Das Ergebnis ist nicht die Summe seiner Teile.', c_neu_laden);
  end if;
  select count(*), coalesce(sum((o->>'e')::bigint), 0) into v_n, v_offen_e from jsonb_array_elements(r->'offene') o;
  if v_n <> (r->>'offen')::integer or v_offen_e <> (r->>'offen_betrag')::numeric then
    perform public.commons_kassa_halt('commons_raum_summe', 'Anzahl oder Betrag der offenen Buchungen stimmen nicht.', c_neu_laden);
  end if;

  v_vv := case when k.verlust_vortragen and b.id is not null and b.raum->>'vortrag_nachher' ~ c_ganz
               then least((b.raum->>'vortrag_nachher')::bigint, 0) else 0 end;
  if (r->>'vortrag_vorher')::bigint <> v_vv then
    perform public.commons_kassa_halt('commons_raum_summe', 'Der Vortrag aus der vorigen Abrechnung stimmt nicht.', c_neu_laden);
  end if;
  v_v := (r->>'ergebnis')::bigint + v_vv;
  v_ein := case when k.verlust_vortragen then greatest(v_v, 0) else greatest((r->>'ergebnis')::bigint, 0) end;
  v_nach := case when k.verlust_vortragen then least(v_v, 0) else 0 end;
  if v_ein > 10000000000 or v_nach < -10000000000 then
    perform public.commons_kassa_halt('commons_raum_betrag', 'Der Vortrag ist groesser, als eine Kassa rechnet.', 'Oefter abrechnen.');
  end if;
  if (r->>'einnahmen')::bigint <> v_ein or (r->>'vortrag_nachher')::bigint <> v_nach then
    perform public.commons_kassa_halt('commons_raum_summe', 'Was zu verteilen ist oder der neue Vortrag stimmt nicht.', c_neu_laden);
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_raum_regeln() from public, anon, authenticated;

drop trigger if exists commons_kassa_raum_regeln on public.commons_kassa_abrechnungen;
create trigger commons_kassa_raum_regeln
  before insert or update on public.commons_kassa_abrechnungen
  for each row execute function public.commons_kassa_raum_regeln();

create or replace function public.commons_kassa_inhalt_pruefen(p_kassa uuid, p_inhalt jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_zahl constant text := '^[0-9]{1,11}$';
  c_unsichtbar constant text := '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]';
  c_unsichtbar_notiz constant text := '[\x01-\x09\x0b-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]';
  v_einnahmen bigint;
  v_modus text;
  v_liste jsonb := '[]'::jsonb;
  v_n integer;
  e jsonb;
  v_fremd text;
  v_art text;
  v_person text;
  v_bez text;
  v_notiz text;
  v_vorab boolean;
  v_bp integer;
  v_cent bigint;
  v_vorab_summe bigint;
  v_bp_summe bigint;
  v_summe bigint;
  v_r bigint;
  v_ziel bigint;
  v_fehlend bigint;
  v_falsch integer;
  v_offen bigint;
  c_form constant text := 'Die Aufteilung kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.';
  c_neu_laden constant text := 'Die Seite neu laden und noch einmal speichern; bleibt es, Claude Bescheid geben.';
begin
  if p_inhalt is null or jsonb_typeof(p_inhalt) <> 'object' then
    perform public.commons_kassa_halt('commons_kassa_form', c_form, c_neu_laden);
  end if;
  select string_agg(k, ', ') into v_fremd from jsonb_object_keys(p_inhalt) k
   where k not in ('v', 'kassa', 'abrechnung', 'monat', 'titel', 'fassung', 'waehrung',
                   'einnahmen', 'modus', 'posten', 'offen', 'unterzeichner', 'erklaerung');
  if v_fremd is not null then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Unbekannte Felder: ' || left(v_fremd, 120), c_neu_laden);
  end if;
  if p_inhalt ? 'waehrung' and p_inhalt->'waehrung' <> '"EUR"'::jsonb then
    perform public.commons_kassa_halt('commons_kassa_form', 'Eine Kassa rechnet nur in Euro.', c_neu_laden);
  end if;

  if jsonb_typeof(p_inhalt->'einnahmen') is distinct from 'number' or (p_inhalt->>'einnahmen') !~ c_zahl then
    perform public.commons_kassa_halt('commons_kassa_betrag',
      'Die Einnahme muss ein ganzer Betrag in Cent sein, ohne Komma und nicht negativ.', 'Die Einnahme neu eintippen.');
  end if;
  v_einnahmen := (p_inhalt->>'einnahmen')::bigint;

  if v_einnahmen > 10000000000
     or (v_einnahmen < 1 and not (v_einnahmen = 0 and exists (
           select 1 from public.commons_kassen k where k.id = p_kassa and k.programm is not null))) then
    perform public.commons_kassa_halt('commons_kassa_betrag',
      'Die Einnahme muss zwischen 0,01 EUR und 100.000.000,00 EUR liegen.', 'Die Einnahme pruefen.');
  end if;

  v_modus := case when jsonb_typeof(p_inhalt->'modus') = 'string' then p_inhalt->>'modus' end;
  if v_modus is null or v_modus not in ('prozent', 'betrag') then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Der Modus ist weder Prozent noch Betrag.', c_neu_laden);
  end if;

  if jsonb_typeof(p_inhalt->'posten') is distinct from 'array' then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Die Posten fehlen.', c_neu_laden);
  end if;
  v_n := jsonb_array_length(p_inhalt->'posten');
  if v_n > 50 then
    perform public.commons_kassa_halt('commons_kassa_zu_viele',
      'Eine Abrechnung hat hoechstens 50 Posten.', 'Posten zusammenfassen.');
  end if;

  for e in select x from jsonb_array_elements(p_inhalt->'posten') x loop
    if jsonb_typeof(e) <> 'object' then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten ist kein Objekt.', c_neu_laden);
    end if;
    select string_agg(k, ', ') into v_fremd from jsonb_object_keys(e) k
     where k not in ('id', 'reihe', 'art', 'person', 'bezeichnung', 'notiz', 'vorab', 'bp', 'cent');
    if v_fremd is not null then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Unbekannte Felder im Posten: ' || left(v_fremd, 120), c_neu_laden);
    end if;
    if jsonb_typeof(e->'id') is distinct from 'string' or (e->>'id') !~ c_uuid then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten hat keine gueltige Kennung.', c_neu_laden);
    end if;

    if jsonb_typeof(e->'reihe') is distinct from 'number' or (e->>'reihe') !~ '^[0-9]{1,2}$' then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten hat keine gueltige Reihe.', c_neu_laden);
    end if;
    if (e->>'reihe')::integer > 49 then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten hat keine gueltige Reihe.', c_neu_laden);
    end if;

    v_art := case when jsonb_typeof(e->'art') = 'string' then e->>'art' end;
    if v_art is null or v_art not in ('mitglied', 'posten') then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten ist weder Person noch Posten.', c_neu_laden);
    end if;

    v_person := null;
    if v_art = 'mitglied' then
      if jsonb_typeof(e->'person') is distinct from 'string' or (e->>'person') !~ c_uuid then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Bei einer Person fehlt die Kennung.', c_neu_laden);
      end if;
      v_person := e->>'person';
      if not exists (select 1 from public.commons_kassa_mitglieder m
                      where m.kassa = p_kassa and m.person = v_person::uuid and m.stand = 'dabei') then
        perform public.commons_kassa_halt('commons_kassa_person',
          'Eine Person in der Aufteilung ist nicht (mehr) Mitglied dieser Kassa. Anteile bekommen nur Mitglieder, die dabei sind.',
          'Neu laden; die Person entfernen oder erst einladen und annehmen lassen.');
      end if;

      if exists (select 1 from public.commons_kassa_mitglieder m
                  where m.kassa = p_kassa and m.person = v_person::uuid and m.ohne_anteil) then
        perform public.commons_kassa_halt('commons_kassa_ohne_anteil',
          'Diese Person ist in dieser Kassa ohne Anteil und unterschreibt nur, dass die Aufteilung gerecht ist.',
          'Ihre Zeile aus der Aufteilung nehmen oder die Markierung aufheben.');
      end if;
    elsif e ? 'person' and jsonb_typeof(e->'person') <> 'null' then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Posten ohne Person traegt eine Person.', c_neu_laden);
    end if;

    if e ? 'bezeichnung' and jsonb_typeof(e->'bezeichnung') not in ('string', 'null') then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Eine Bezeichnung ist kein Text.', c_neu_laden);
    end if;
    v_bez := coalesce(e->>'bezeichnung', '');
    if char_length(v_bez) > 80 or v_bez ~ c_unsichtbar then
      perform public.commons_kassa_halt('commons_kassa_text',
        'Eine Bezeichnung ist laenger als 80 Zeichen oder enthaelt Steuer- oder unsichtbare Zeichen.',
        'Die Bezeichnung kuerzen und neu eintippen statt einfuegen.');
    end if;
    if v_art = 'posten' and btrim(v_bez) = '' then
      perform public.commons_kassa_halt('commons_kassa_text',
        'Ein Posten ohne Person braucht eine Bezeichnung, sonst weiss niemand, wofuer das Geld ist.',
        'Eine Bezeichnung eintragen, z.B. Nebenkosten.');
    end if;
    if e ? 'notiz' and jsonb_typeof(e->'notiz') not in ('string', 'null') then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Eine Notiz ist kein Text.', c_neu_laden);
    end if;
    v_notiz := coalesce(e->>'notiz', '');
    if char_length(v_notiz) > 300 or v_notiz ~ c_unsichtbar_notiz then
      perform public.commons_kassa_halt('commons_kassa_text',
        'Eine Notiz ist laenger als 300 Zeichen oder enthaelt Steuer- oder unsichtbare Zeichen.',
        'Die Notiz kuerzen und neu eintippen statt einfuegen.');
    end if;

    if e ? 'vorab' and jsonb_typeof(e->'vorab') not in ('boolean', 'null') then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' vorab ist weder ja noch nein.', c_neu_laden);
    end if;
    v_vorab := coalesce((e->>'vorab')::boolean, false);
    if v_vorab and (v_art <> 'posten' or v_modus <> 'prozent') then
      perform public.commons_kassa_halt('commons_kassa_form',
        c_form || ' Vorab abziehen geht nur bei einem Posten ohne Person im Prozent-Modus.', c_neu_laden);
    end if;

    if jsonb_typeof(e->'cent') is distinct from 'number' or (e->>'cent') !~ c_zahl then
      perform public.commons_kassa_halt('commons_kassa_betrag',
        'Jeder Betrag muss ein ganzer Betrag in Cent sein, ohne Komma und nicht negativ.', 'Den Betrag neu eintippen.');
    end if;
    v_cent := (e->>'cent')::bigint;
    if v_cent > v_einnahmen then
      perform public.commons_kassa_halt('commons_kassa_ueberverteilt',
        'Ein einzelner Betrag ist groesser als die ganze Einnahme.', 'Die Betraege pruefen.');
    end if;

    if v_modus = 'prozent' and not v_vorab then
      if jsonb_typeof(e->'bp') is distinct from 'number' or (e->>'bp') !~ '^[0-9]{1,5}$' then
        perform public.commons_kassa_halt('commons_kassa_prozent',
          'Ein Prozentsatz fehlt oder liegt nicht zwischen 0,00 und 100,00 % mit hoechstens zwei Nachkommastellen.',
          'Den Prozentsatz neu eintippen.');
      end if;
      v_bp := (e->>'bp')::integer;
      if v_bp > 10000 then
        perform public.commons_kassa_halt('commons_kassa_prozent',
          'Ein Prozentsatz liegt ueber 100,00 %.', 'Den Prozentsatz neu eintippen.');
      end if;
    else
      if e ? 'bp' and jsonb_typeof(e->'bp') <> 'null' then
        perform public.commons_kassa_halt('commons_kassa_form',
          c_form || ' Ein Prozentsatz steht dort, wo ein fester Betrag gilt.', c_neu_laden);
      end if;
      v_bp := null;
    end if;

    v_liste := v_liste || jsonb_build_array(jsonb_build_object(
      'id', e->>'id', 'reihe', (e->>'reihe')::integer, 'art', v_art, 'person', v_person,
      'bezeichnung', v_bez, 'notiz', v_notiz, 'vorab', v_vorab, 'bp', v_bp, 'cent', v_cent));
  end loop;

  if (select count(distinct x->>'id') from jsonb_array_elements(v_liste) x) <> v_n
     or (select count(distinct x->>'reihe') from jsonb_array_elements(v_liste) x) <> v_n then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Kennung oder Reihe kommt doppelt vor.', c_neu_laden);
  end if;
  if (select count(x->>'person') - count(distinct x->>'person') from jsonb_array_elements(v_liste) x
       where x->>'art' = 'mitglied') > 0 then
    perform public.commons_kassa_halt('commons_kassa_doppelt',
      'Eine Person steht zweimal in der Aufteilung.', 'Die beiden Zeilen zu einer zusammenfassen.');
  end if;

  if v_modus = 'betrag' then
    select coalesce(sum((x->>'cent')::bigint), 0) into v_summe from jsonb_array_elements(v_liste) x;
    if v_summe > v_einnahmen then
      perform public.commons_kassa_halt('commons_kassa_ueberverteilt',
        'Die Betraege zusammen sind mehr als die Einnahme.', 'Betraege senken oder die Einnahme pruefen.');
    end if;
    v_offen := v_einnahmen - v_summe;
  else
    select coalesce(sum((x->>'cent')::bigint) filter (where (x->>'vorab')::boolean), 0),
           coalesce(sum((x->>'bp')::bigint) filter (where not (x->>'vorab')::boolean), 0)
      into v_vorab_summe, v_bp_summe
      from jsonb_array_elements(v_liste) x;
    if v_vorab_summe > v_einnahmen then
      perform public.commons_kassa_halt('commons_kassa_ueberverteilt',
        'Was vorab abgeht, ist mehr als die Einnahme.', 'Die festen Betraege pruefen.');
    end if;
    if v_bp_summe > 10000 then
      perform public.commons_kassa_halt('commons_kassa_ueberverteilt',
        'Die Prozente zusammen sind mehr als 100 %.', 'Prozente senken, bis die Summe hoechstens 100,00 % ist.');
    end if;
    v_r := v_einnahmen - v_vorab_summe;
    v_ziel := (v_r * v_bp_summe) / 10000;
    select v_ziel - coalesce(sum((v_r * (x->>'bp')::bigint) / 10000), 0) into v_fehlend
      from jsonb_array_elements(v_liste) x where not (x->>'vorab')::boolean;
    select count(*) into v_falsch from (
      select (x->>'cent')::bigint as cent,
             (v_r * (x->>'bp')::bigint) / 10000
               + case when row_number() over (
                        order by (v_r * (x->>'bp')::bigint) % 10000 desc, (x->>'reihe')::integer asc, (x->>'id') collate "C" asc
                      ) <= v_fehlend then 1 else 0 end as soll
        from jsonb_array_elements(v_liste) x
       where not (x->>'vorab')::boolean
    ) t where t.cent <> t.soll;
    if v_falsch > 0 then
      perform public.commons_kassa_halt('commons_kassa_rechnung',
        'Die Cent-Betraege passen nicht zu den Prozenten nach der vereinbarten Rechnung (groesster Rest). Gespeichert wurde nichts.',
        'Neu laden und noch einmal speichern; bleibt es, Claude Bescheid geben (Rechnung in kassa.ts und in der Datenbank weichen ab).');
    end if;
    v_offen := v_r - v_ziel;
  end if;

  if jsonb_typeof(p_inhalt->'offen') is distinct from 'number' or (p_inhalt->>'offen') !~ c_zahl then
    perform public.commons_kassa_halt('commons_kassa_rechnung',
      'Der Betrag "Noch offen" fehlt oder ist kein ganzer Betrag in Cent. Gespeichert wurde nichts.',
      'Neu laden und noch einmal speichern; bleibt es, Claude Bescheid geben.');
  end if;
  if (p_inhalt->>'offen')::bigint <> v_offen then
    perform public.commons_kassa_halt('commons_kassa_rechnung',
      'Der Betrag "Noch offen" stimmt nicht mit der Rechnung ueberein. Gespeichert wurde nichts.',
      'Neu laden und noch einmal speichern; bleibt es, Claude Bescheid geben.');
  end if;

  return jsonb_build_object(
    'einnahmen', v_einnahmen,
    'modus', v_modus,
    'posten', coalesce((select jsonb_agg(x order by (x->>'reihe')::integer) from jsonb_array_elements(v_liste) x), '[]'::jsonb),
    'offen', v_offen);
end $$;

revoke all on function public.commons_kassa_inhalt_pruefen(uuid, jsonb) from public, anon, authenticated;

create or replace function public.commons_kassa_fassung_neu(
  p_abrechnung uuid, p_von uuid, p_erwartet integer, p_inhalt jsonb, p_freigeben boolean, p_grund text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.kassa_weg', true), '');
  a public.commons_kassa_abrechnungen%rowtype;
  v_archiv timestamptz;
  v_rolle text;
  v_teile jsonb;
  v_unter jsonb;
  v_alt jsonb;
  v_inhalt jsonb;
  v_nr integer;
  v_summe text;
  v_status text;
  v_neu boolean := false;
  v_fehlen integer;
begin
  select * into a from public.commons_kassa_abrechnungen where id = p_abrechnung for update;
  if not found or p_von is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  select archiviert_am into v_archiv from public.commons_kassen where id = a.kassa for share;
  select rolle into v_rolle from public.commons_kassa_mitglieder
   where kassa = a.kassa and person = p_von and stand = 'dabei' for share;
  if v_rolle is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  if v_archiv is not null then
    perform public.commons_kassa_halt('commons_kassa_archiviert',
      'Diese Kassa ist archiviert und nur noch lesbar.', 'Der Inhaber stellt sie zuerst wieder her.');
  end if;
  if v_rolle not in ('inhaber', 'chef') then
    perform public.commons_kassa_halt('commons_kassa_keine_rechte',
      'Aufteilungen bearbeiten nur Inhaber und Chefs.', 'Einen Chef bitten, oder der Inhaber macht dich zum Chef.');
  end if;
  if a.status in ('abgeschlossen', 'verworfen') then
    perform public.commons_kassa_halt('commons_kassa_nicht_offen',
      'Diese Abrechnung ist ' || case when a.status = 'abgeschlossen' then 'abgeschlossen' else 'verworfen' end
        || ' und wird nicht mehr bearbeitet.',
      case when a.status = 'abgeschlossen' then 'Wieder oeffnen (mit Grund und zweitem Faktor) oder eine neue Abrechnung anlegen.'
           else 'Eine neue Abrechnung anlegen.' end);
  end if;
  if p_erwartet is null or p_erwartet <> a.fassung then
    perform public.commons_kassa_halt('commons_kassa_veraltet',
      'Inzwischen hat jemand anderes diese Abrechnung geaendert. Deine Fassung ist nicht mehr die aktuelle.',
      'Neu laden, die Aenderung ansehen und dann noch einmal speichern.');
  end if;
  if p_freigeben is null or char_length(coalesce(p_grund, '')) > 300 then
    perform public.commons_kassa_halt('commons_kassa_form',
      'Die Anfrage kam nicht in der vereinbarten Form an. Gespeichert wurde nichts.', 'Die Seite neu laden.');
  end if;

  if a.raum is not null then
    if jsonb_typeof(p_inhalt->'einnahmen') is distinct from 'number' or (p_inhalt->>'einnahmen') is distinct from (a.raum->>'einnahmen') then
      perform public.commons_kassa_halt('commons_raum_einnahme',
        'Was zu verteilen ist, steht im Schnappschuss der Abrechnung und laesst sich nicht aendern. Gespeichert wurde nichts.',
        'Neu laden; nur die Aufteilung aendern.');
    end if;
  elsif jsonb_typeof(p_inhalt->'einnahmen') = 'number' and (p_inhalt->>'einnahmen') = '0' then
    perform public.commons_kassa_halt('commons_kassa_betrag',
      'Die Einnahme muss zwischen 0,01 EUR und 100.000.000,00 EUR liegen.', 'Die Einnahme pruefen.');
  end if;

  v_teile := public.commons_kassa_inhalt_pruefen(a.kassa, p_inhalt);
  select coalesce(jsonb_agg(to_jsonb(m.person::text) order by m.person), '[]'::jsonb) into v_unter
    from public.commons_kassa_mitglieder m where m.kassa = a.kassa and m.stand = 'dabei';

  if a.fassung > 0 then
    select f.inhalt into v_alt from public.commons_kassa_fassungen f where f.abrechnung = a.id and f.nr = a.fassung;
  end if;
  v_nr := a.fassung;
  v_inhalt := jsonb_build_object(
    'v', 1, 'kassa', a.kassa, 'abrechnung', a.id, 'monat', a.monat, 'titel', a.titel,
    'fassung', v_nr, 'waehrung', 'EUR', 'einnahmen', v_teile->'einnahmen', 'modus', v_teile->'modus',
    'posten', v_teile->'posten', 'offen', v_teile->'offen', 'unterzeichner', v_unter, 'erklaerung', 'v1');

  if a.raum is not null then
    v_inhalt := v_inhalt || jsonb_build_object('raum', jsonb_build_object(
      'stichtag', a.stichtag, 'von', a.raum->'von', 'ergebnis', a.raum->'ergebnis',
      'vortrag_vorher', a.raum->'vortrag_vorher', 'vortrag_nachher', a.raum->'vortrag_nachher', 'einnahmen', a.raum->'einnahmen',
      'mitgenommen', a.raum->'mitgenommen', 'mitgenommen_betrag', a.raum->'mitgenommen_betrag',
      'nachtrag', a.raum->'nachtrag', 'nachtrag_ergebnis', a.raum->'nachtrag_ergebnis',
      'schnappschuss', encode(sha256(convert_to(a.raum::text, 'UTF8')), 'hex')));
  end if;

  perform set_config('commons.kassa_weg', 'abrechnung:' || a.id::text, true);

  if v_alt is null or v_alt <> v_inhalt then
    v_nr := a.fassung + 1;
    v_inhalt := jsonb_set(v_inhalt, '{fassung}', to_jsonb(v_nr));
    v_summe := encode(sha256(convert_to(v_inhalt::text, 'UTF8')), 'hex');
    insert into public.commons_kassa_fassungen (abrechnung, nr, inhalt, pruefsumme, einnahmen_cent, offen_cent, von, grund)
    values (a.id, v_nr, v_inhalt, v_summe, (v_teile->>'einnahmen')::bigint, (v_teile->>'offen')::bigint, p_von, coalesce(p_grund, ''));
    insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
    values (a.kassa, a.id, 'fassung', p_von, jsonb_build_object('nr', v_nr, 'pruefsumme', left(v_summe, 16)));
    v_neu := true;
  else
    v_summe := encode(sha256(convert_to(v_alt::text, 'UTF8')), 'hex');
  end if;

  v_status := case when p_freigeben then 'zur_unterschrift' else 'entwurf' end;
  if v_neu or v_status <> a.status then
    update public.commons_kassa_abrechnungen
       set fassung = v_nr, status = v_status, geaendert_am = now()
     where id = a.id;
  end if;
  if v_status <> a.status then
    insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
    values (a.kassa, a.id, case when p_freigeben then 'freigegeben' else 'zurueckgezogen' end, p_von,
            jsonb_build_object('nr', v_nr));
  end if;

  if v_status = 'zur_unterschrift' and not v_neu then
    select count(*) into v_fehlen
      from jsonb_array_elements_text(v_inhalt->'unterzeichner') u(person)
     where not exists (select 1 from public.commons_kassa_unterschriften s
                        where s.abrechnung = a.id and s.fassung = v_nr and s.person = u.person::uuid);
    if v_fehlen = 0 then
      update public.commons_kassa_abrechnungen
         set status = 'abgeschlossen', abgeschlossen_am = now(), geaendert_am = now()
       where id = a.id;
      insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
      values (a.kassa, a.id, 'abgeschlossen', p_von, jsonb_build_object('nr', v_nr));
      v_status := 'abgeschlossen';
    end if;
  end if;

  perform set_config('commons.kassa_weg', v_marke, true);
  return jsonb_build_object('nr', v_nr, 'pruefsumme', v_summe, 'status', v_status, 'neu', v_neu);
end $$;

revoke all on function public.commons_kassa_fassung_neu(uuid, uuid, integer, jsonb, boolean, text) from public, anon, authenticated;

