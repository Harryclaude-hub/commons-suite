

create or replace function public.commons_kassa_raum_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_inhaber uuid;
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
       where m.kassa = new.kassa and m.person = new.erstellt_von and m.rolle in ('inhaber', 'chef') and m.stand = 'dabei') then
    perform public.commons_kassa_halt('commons_raum_nur_inhaber',
      'Mit den Programm-Daten rechnen nur der Inhaber und die Chefs.', 'Den Inhaber oder einen Chef bitten abzurechnen.');
  end if;
  select m.person into v_inhaber from public.commons_kassa_mitglieder m
   where m.kassa = new.kassa and m.rolle = 'inhaber' and m.stand = 'dabei';
  if jsonb_typeof(r) <> 'object'
     or exists (select 1 from jsonb_object_keys(r) x where x <> all (c_felder))
     or (select count(*) from jsonb_object_keys(r)) <> array_length(c_felder, 1) then
    perform public.commons_kassa_halt('commons_raum_form', c_form || ' Felder fehlen oder sind unbekannt.', c_neu_laden);
  end if;
  if r->'v' is distinct from '1'::jsonb or v_inhaber is null or r->>'quelle' is distinct from v_inhaber::text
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
  if b.id is not null and b.raum->>'quelle' = r->>'quelle' then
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

