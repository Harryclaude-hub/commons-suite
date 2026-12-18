
create or replace function public.commons_kassa_rechenweg_pruefen(p_weg jsonb, p_teile jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  c_unsichtbar constant text := '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]';
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_zahl constant text := '^[0-9]{1,11}$';
  c_form constant text := 'Der Rechenweg passt nicht zur Aufteilung. Gespeichert wurde nichts.';
  c_neu_laden constant text := 'Die Seite neu laden und noch einmal speichern; bleibt es, Claude Bescheid geben.';
  v_stand jsonb := '{}'::jsonb;
  v_topf bigint;
  s jsonb;
  t jsonb;
  v_von text;
  v_an text;
  v_basis bigint;
  v_betrag bigint;
  v_bp bigint;
  v_summe_bp bigint;
  v_summe bigint;
  v_n integer;
  v_k text;
  p jsonb;
  v_key text;
begin
  if p_weg is null then return null; end if;
  if jsonb_typeof(p_weg) <> 'object' or pg_column_size(p_weg) > 24576 then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Der Rechenweg ist zu gross oder kein Objekt.', c_neu_laden);
  end if;
  if exists (select 1 from jsonb_object_keys(p_weg) k where k not in ('v', 'start', 'schritte'))
     or p_weg->'v' is distinct from '1'::jsonb then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Unbekannte Felder im Rechenweg.', c_neu_laden);
  end if;
  if jsonb_typeof(p_weg->'start') is distinct from 'number' or (p_weg->>'start') !~ c_zahl
     or (p_weg->>'start')::bigint <> (p_teile->>'einnahmen')::bigint then
    perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Der Rechenweg beginnt nicht bei der Einnahme.', c_neu_laden);
  end if;
  if p_teile->>'modus' <> 'betrag' then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Mit Rechenweg stehen die Posten als feste Betraege da.', c_neu_laden);
  end if;
  if jsonb_typeof(p_weg->'schritte') is distinct from 'array' or jsonb_array_length(p_weg->'schritte') not between 1 and 30 then
    perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Rechenweg hat 1 bis 30 Schritte.', c_neu_laden);
  end if;
  if exists (select 1 from jsonb_path_query(p_weg, 'strict $.**') x
              where jsonb_typeof(x) = 'string' and (char_length(x #>> '{}') > 120 or (x #>> '{}') ~ c_unsichtbar)) then
    perform public.commons_kassa_halt('commons_kassa_text', 'Ein Name oder eine Notiz im Rechenweg ist zu lang oder enthaelt unsichtbare Zeichen.',
      'Kuerzen und neu eintippen statt einfuegen.');
  end if;

  v_topf := (p_weg->>'start')::bigint;
  for s in select x from jsonb_array_elements(p_weg->'schritte') x loop
    if jsonb_typeof(s) <> 'object' then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Schritt ist kein Objekt.', c_neu_laden);
    end if;
    if s ? 'notiz' and (jsonb_typeof(s->'notiz') <> 'string' or char_length(s->>'notiz') not between 1 and 80) then
      perform public.commons_kassa_halt('commons_kassa_text', 'Eine Notiz im Rechenweg hat hoechstens 80 Zeichen.', 'Kuerzen.');
    end if;
    if jsonb_typeof(s->'basis') is distinct from 'number' or (s->>'basis') !~ c_zahl
       or jsonb_typeof(s->'betrag') is distinct from 'number' or (s->>'betrag') !~ c_zahl then
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Schritt ohne Basis oder Betrag.', c_neu_laden);
    end if;
    v_basis := (s->>'basis')::bigint;
    v_betrag := (s->>'betrag')::bigint;

    if s->>'art' = 'abzug' then
      if exists (select 1 from jsonb_object_keys(s) k where k not in ('art', 'von', 'an', 'cent', 'bp', 'basis', 'betrag', 'notiz')) then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Unbekannte Felder in einem Abzug.', c_neu_laden);
      end if;
      v_von := s->>'von';
      v_an := s->>'an';
      if jsonb_typeof(s->'von') is distinct from 'string' or jsonb_typeof(s->'an') is distinct from 'string' or v_von = v_an
         or not (v_von = 'topf' or (left(v_von, 2) = 'm:' and substr(v_von, 3) ~ c_uuid) or (left(v_von, 2) = 'n:' and char_length(v_von) between 3 and 42))
         or not (v_an = 'topf' or (left(v_an, 2) = 'm:' and substr(v_an, 3) ~ c_uuid) or (left(v_an, 2) = 'n:' and char_length(v_an) between 3 and 42)) then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Abzug nennt von oder an nicht richtig.', c_neu_laden);
      end if;
      if v_von <> 'topf' and not (v_stand ? v_von) then
        perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Ein Abzug bei jemandem, der bis dahin nichts bekommt.', c_neu_laden);
      end if;
      if v_basis <> (case when v_von = 'topf' then v_topf else (v_stand->>v_von)::bigint end) then
        perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Die Basis eines Abzugs stimmt nicht.', c_neu_laden);
      end if;
      if (s ? 'cent') = (s ? 'bp') then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Abzug braucht Betrag oder Prozent.', c_neu_laden);
      end if;
      if s ? 'cent' then
        if jsonb_typeof(s->'cent') <> 'number' or (s->>'cent') !~ c_zahl or (s->>'cent')::bigint <> v_betrag then
          perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Der Betrag eines Abzugs stimmt nicht.', c_neu_laden);
        end if;
      else
        if jsonb_typeof(s->'bp') <> 'number' or (s->>'bp') !~ '^[0-9]{1,5}$' or (s->>'bp')::bigint > 10000
           or v_betrag <> (v_basis * (s->>'bp')::bigint) / 10000 then
          perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Ein Abzug in Prozent ist falsch gerechnet.', c_neu_laden);
        end if;
      end if;
      if v_betrag > v_basis then
        perform public.commons_kassa_halt('commons_kassa_ueberverteilt', 'In einem Schritt geht mehr ab, als da ist.', 'Den Betrag pruefen.');
      end if;
      if v_von = 'topf' then v_topf := v_topf - v_betrag;
      else v_stand := jsonb_set(v_stand, array[v_von], to_jsonb((v_stand->>v_von)::bigint - v_betrag)); end if;
      if v_an = 'topf' then v_topf := v_topf + v_betrag;
      else v_stand := jsonb_set(v_stand, array[v_an], to_jsonb(coalesce((v_stand->>v_an)::bigint, 0) + v_betrag)); end if;

    elsif s->>'art' = 'verteilen' then
      if exists (select 1 from jsonb_object_keys(s) k where k not in ('art', 'anteile', 'basis', 'betrag', 'notiz')) then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Unbekannte Felder beim Verteilen.', c_neu_laden);
      end if;
      if v_basis <> v_topf then
        perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Verteilt wird nicht der Topf, wie er gerade ist.', c_neu_laden);
      end if;
      if jsonb_typeof(s->'anteile') is distinct from 'array' or jsonb_array_length(s->'anteile') not between 1 and 50 then
        perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Verteilen an 1 bis 50 Empfaenger.', c_neu_laden);
      end if;
      v_summe_bp := 0;
      v_summe := 0;
      for t in select x from jsonb_array_elements(s->'anteile') x loop
        v_an := t->>'an';
        if jsonb_typeof(t) <> 'object' or exists (select 1 from jsonb_object_keys(t) k where k not in ('an', 'bp', 'betrag'))
           or jsonb_typeof(t->'an') is distinct from 'string'
           or not ((left(v_an, 2) = 'm:' and substr(v_an, 3) ~ c_uuid) or (left(v_an, 2) = 'n:' and char_length(v_an) between 3 and 42))
           or jsonb_typeof(t->'bp') is distinct from 'number' or (t->>'bp') !~ '^[0-9]{1,5}$'
           or jsonb_typeof(t->'betrag') is distinct from 'number' or (t->>'betrag') !~ c_zahl then
          perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Anteil ist nicht lesbar.', c_neu_laden);
        end if;
        v_bp := (t->>'bp')::bigint;
        if v_bp > 10000 or (t->>'betrag')::bigint not between (v_basis * v_bp) / 10000 and (v_basis * v_bp) / 10000 + 1 then
          perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Ein Anteil ist falsch gerechnet.', c_neu_laden);
        end if;
        v_summe_bp := v_summe_bp + v_bp;
        v_summe := v_summe + (t->>'betrag')::bigint;
        v_stand := jsonb_set(v_stand, array[v_an], to_jsonb(coalesce((v_stand->>v_an)::bigint, 0) + (t->>'betrag')::bigint));
      end loop;
      if (select count(distinct x->>'an') from jsonb_array_elements(s->'anteile') x) <> jsonb_array_length(s->'anteile') then
        perform public.commons_kassa_halt('commons_kassa_doppelt', 'In einem Schritt steht jemand zweimal.', 'Zusammenfassen.');
      end if;
      if v_summe_bp > 10000 then
        perform public.commons_kassa_halt('commons_kassa_ueberverteilt', 'In einem Schritt sind es zusammen mehr als 100 %.', 'Prozente senken.');
      end if;
      if v_summe <> v_betrag or v_betrag <> (v_basis * v_summe_bp) / 10000 then
        perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Ein Verteilen ist falsch gerechnet.', c_neu_laden);
      end if;
      v_topf := v_topf - v_betrag;
    else
      perform public.commons_kassa_halt('commons_kassa_form', c_form || ' Ein Schritt ist weder Abzug noch Verteilen.', c_neu_laden);
    end if;
  end loop;
  if v_topf <> (p_teile->>'offen')::bigint then
    perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' "Noch offen" stimmt nicht mit dem Rechenweg.', c_neu_laden);
  end if;
  select count(*) into v_n from jsonb_object_keys(v_stand);
  if v_n <> jsonb_array_length(p_teile->'posten') then
    perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Die Empfaenger im Rechenweg sind nicht genau die Posten.', c_neu_laden);
  end if;
  for p in select x from jsonb_array_elements(p_teile->'posten') x loop
    v_key := case when p->>'art' = 'mitglied' then 'm:' || (p->>'person') else 'n:' || (p->>'bezeichnung') end;
    if not (v_stand ? v_key) or (v_stand->>v_key)::bigint <> (p->>'cent')::bigint then
      perform public.commons_kassa_halt('commons_kassa_rechnung', c_form || ' Ein Posten passt nicht zum Rechenweg.', c_neu_laden);
    end if;
  end loop;
  select count(*) into v_n from (select lower(k) from jsonb_object_keys(v_stand) k where left(k, 2) = 'n:' group by lower(k) having count(*) > 1) d;
  if v_n > 0 then
    perform public.commons_kassa_halt('commons_kassa_doppelt', 'Zwei Empfaenger heissen gleich.', 'Einen umbenennen.');
  end if;
  return p_weg;
end $$;

revoke all on function public.commons_kassa_rechenweg_pruefen(jsonb, jsonb) from public, anon, authenticated;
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
  v_weg jsonb;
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
  if p_inhalt is not null and jsonb_typeof(p_inhalt) = 'object' then
    v_teile := public.commons_kassa_inhalt_pruefen(a.kassa, p_inhalt - 'rechenweg');
  else
    v_teile := public.commons_kassa_inhalt_pruefen(a.kassa, p_inhalt);
  end if;
  if p_inhalt ? 'rechenweg' and jsonb_typeof(p_inhalt->'rechenweg') <> 'null' then
    v_weg := public.commons_kassa_rechenweg_pruefen(p_inhalt->'rechenweg', v_teile);
  end if;
  select coalesce(jsonb_agg(to_jsonb(m.person::text) order by m.person), '[]'::jsonb) into v_unter
    from public.commons_kassa_mitglieder m where m.kassa = a.kassa and m.stand = 'dabei';

  if a.fassung > 0 then
    select f.inhalt into v_alt from public.commons_kassa_fassungen f where f.abrechnung = a.id and f.nr = a.fassung;
  end if;
  v_nr := a.fassung;
  v_inhalt := jsonb_build_object(
    'v', 1, 'kassa', a.kassa, 'abrechnung', a.id, 'monat', a.monat, 'titel', a.titel,
    'fassung', v_nr, 'waehrung', 'EUR', 'einnahmen', v_teile->'einnahmen', 'modus', v_teile->'modus',
    'posten', v_teile->'posten', 'offen', v_teile->'offen', 'unterzeichner', v_unter,
    'erklaerung', coalesce(v_alt->>'erklaerung', 'v2'));
  if a.raum is not null then
    v_inhalt := v_inhalt || jsonb_build_object('raum', jsonb_build_object(
      'stichtag', a.stichtag, 'von', a.raum->'von', 'ergebnis', a.raum->'ergebnis',
      'vortrag_vorher', a.raum->'vortrag_vorher', 'vortrag_nachher', a.raum->'vortrag_nachher', 'einnahmen', a.raum->'einnahmen',
      'mitgenommen', a.raum->'mitgenommen', 'mitgenommen_betrag', a.raum->'mitgenommen_betrag',
      'nachtrag', a.raum->'nachtrag', 'nachtrag_ergebnis', a.raum->'nachtrag_ergebnis',
      'schnappschuss', encode(sha256(convert_to(a.raum::text, 'UTF8')), 'hex')));
  end if;
  if v_weg is not null then
    v_inhalt := v_inhalt || jsonb_build_object('rechenweg', v_weg);
  end if;

  perform set_config('commons.kassa_weg', 'abrechnung:' || a.id::text, true);

  if v_alt is null or v_alt <> v_inhalt then
    v_nr := a.fassung + 1;
    v_inhalt := jsonb_set(jsonb_set(v_inhalt, '{fassung}', to_jsonb(v_nr)), '{erklaerung}', '"v2"'::jsonb);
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
create table if not exists public.commons_kassa_erhalten (
  abrechnung  uuid not null,
  fassung     integer not null,
  person      uuid not null,
  pruefsumme  text not null check (pruefsumme ~ '^[0-9a-f]{64}$'),
  cent        bigint not null check (cent between 0 and 10000000000),
  sitzung     uuid,
  am          timestamptz not null default now(),
  primary key (abrechnung, fassung, person),
  constraint commons_kassa_erhalten_fassung_fkey foreign key (abrechnung, fassung, pruefsumme)
    references public.commons_kassa_fassungen (abrechnung, nr, pruefsumme) on delete restrict
);
create index if not exists commons_kassa_erhalten_person_idx on public.commons_kassa_erhalten (person, am desc);

alter table public.commons_kassa_erhalten enable row level security;
revoke all on table public.commons_kassa_erhalten from public, anon, authenticated;

drop trigger if exists commons_kassa_erhalten_fest on public.commons_kassa_erhalten;
create trigger commons_kassa_erhalten_fest
  before insert or update or delete on public.commons_kassa_erhalten
  for each row execute function public.commons_kassa_unveraenderlich();
drop trigger if exists commons_kassa_erhalten_nie_leeren on public.commons_kassa_erhalten;
create trigger commons_kassa_erhalten_nie_leeren
  before truncate on public.commons_kassa_erhalten
  for each statement execute function public.commons_kassa_unveraenderlich();
alter table public.commons_kassa_verlauf drop constraint if exists commons_kassa_verlauf_art_check;
alter table public.commons_kassa_verlauf add constraint commons_kassa_verlauf_art_check
  check (art in ('angelegt', 'geaendert', 'eingeladen', 'beigetreten', 'abgelehnt',
                 'rolle', 'entfernt', 'ausgetreten', 'nachfolge', 'uebergeben', 'archiviert', 'wiederhergestellt',
                 'abrechnung', 'fassung', 'freigegeben', 'zurueckgezogen', 'unterschrieben', 'abgeschlossen',
                 'geoeffnet', 'verworfen', 'einwand', 'erhalten'));
create or replace function public.commons_kassa_unterschreiben(
  p_abrechnung uuid, p_person uuid, p_fassung integer, p_pruefsumme text, p_erklaerung text, p_sitzung uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.kassa_weg', true), '');
  a public.commons_kassa_abrechnungen%rowtype;
  f public.commons_kassa_fassungen%rowtype;
  v_archiv timestamptz;
  v_dabei boolean;
  v_soll text;
  v_fehlen integer;
  v_status text;
begin
  select * into a from public.commons_kassa_abrechnungen where id = p_abrechnung for update;
  if not found or p_person is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  select archiviert_am into v_archiv from public.commons_kassen where id = a.kassa for share;
  select true into v_dabei from public.commons_kassa_mitglieder
   where kassa = a.kassa and person = p_person and stand = 'dabei' for share;
  if v_dabei is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  if v_archiv is not null then
    perform public.commons_kassa_halt('commons_kassa_archiviert',
      'Diese Kassa ist archiviert und nur noch lesbar.', 'Der Inhaber stellt sie zuerst wieder her.');
  end if;
  if a.status <> 'zur_unterschrift' then
    perform public.commons_kassa_halt('commons_kassa_nicht_zur_unterschrift',
      case a.status when 'entwurf' then 'Diese Abrechnung ist noch ein Entwurf und nicht zur Unterschrift freigegeben.'
                    when 'abgeschlossen' then 'Diese Abrechnung ist schon abgeschlossen.'
                    else 'Diese Abrechnung ist verworfen.' end,
      'Neu laden; unterschreiben geht erst, wenn ein Chef sie freigibt.');
  end if;
  select * into f from public.commons_kassa_fassungen where abrechnung = a.id and nr = a.fassung;
  if p_fassung is null or p_pruefsumme is null or p_fassung <> a.fassung or p_pruefsumme <> f.pruefsumme then
    perform public.commons_kassa_halt('commons_kassa_veraltet',
      'Die Aufteilung wurde geaendert, seit du sie geoeffnet hast. Eine Unterschrift gilt nur fuer genau die Fassung, die du siehst.',
      'Neu laden, die neue Fassung ansehen und dann unterschreiben.');
  end if;
  if not ((f.inhalt->'unterzeichner') ? p_person::text) then
    perform public.commons_kassa_halt('commons_kassa_kein_unterzeichner',
      'Du bist erst nach dem Speichern dieser Fassung dazugekommen und stehst nicht in ihr.',
      'Ein Chef speichert die Abrechnung neu, dann kannst du unterschreiben.');
  end if;
  if f.inhalt->>'erklaerung' = 'v2' then
    if p_erklaerung is null or p_erklaerung not in ('gerecht', 'erhalten_und_gerecht') then
      perform public.commons_kassa_halt('commons_kassa_erklaerung',
        'Mit deiner Unterschrift bestaetigst du, dass die Aufteilung gerecht ist. Den Erhalt bestaetigst du danach eigens.',
        'Neu laden und die angezeigte Erklaerung bestaetigen.');
    end if;
    v_soll := 'gerecht';
  else
    v_soll := case when exists (select 1 from jsonb_array_elements(f.inhalt->'posten') x
                                 where x->>'art' = 'mitglied' and x->>'person' = p_person::text)
                   then 'erhalten_und_gerecht' else 'gerecht' end;
    if p_erklaerung is distinct from v_soll then
      perform public.commons_kassa_halt('commons_kassa_erklaerung',
        'Die Erklaerung passt nicht zu dir: mit eigenem Anteil bestaetigst du Erhalt und Aufteilung, ohne Anteil nur die Aufteilung.',
        'Neu laden und die angezeigte Erklaerung bestaetigen.');
    end if;
  end if;
  if exists (select 1 from public.commons_kassa_unterschriften s
              where s.abrechnung = a.id and s.fassung = a.fassung and s.person = p_person) then
    perform public.commons_kassa_halt('commons_kassa_schon_unterschrieben',
      'Du hast diese Fassung schon unterschrieben.', 'Nichts weiter; neu laden zeigt den Stand.');
  end if;

  perform set_config('commons.kassa_weg', 'abrechnung:' || a.id::text, true);
  insert into public.commons_kassa_unterschriften (abrechnung, fassung, person, pruefsumme, erklaerung, sitzung)
  values (a.id, a.fassung, p_person, f.pruefsumme, v_soll, p_sitzung);
  insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
  values (a.kassa, a.id, 'unterschrieben', p_person, jsonb_build_object('nr', a.fassung));

  select count(*) into v_fehlen
    from jsonb_array_elements_text(f.inhalt->'unterzeichner') u(person)
   where not exists (select 1 from public.commons_kassa_unterschriften s
                      where s.abrechnung = a.id and s.fassung = a.fassung and s.person = u.person::uuid);
  v_status := a.status;
  if v_fehlen = 0 then
    update public.commons_kassa_abrechnungen
       set status = 'abgeschlossen', abgeschlossen_am = now(), geaendert_am = now()
     where id = a.id;
    insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
    values (a.kassa, a.id, 'abgeschlossen', p_person, jsonb_build_object('nr', a.fassung));
    v_status := 'abgeschlossen';
  end if;

  perform set_config('commons.kassa_weg', v_marke, true);
  return jsonb_build_object('status', v_status, 'fehlen', v_fehlen);
end $$;

revoke all on function public.commons_kassa_unterschreiben(uuid, uuid, integer, text, text, uuid) from public, anon, authenticated;
create or replace function public.commons_kassa_erhalten_bestaetigen(
  p_abrechnung uuid, p_person uuid, p_fassung integer, p_pruefsumme text, p_sitzung uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.kassa_weg', true), '');
  a public.commons_kassa_abrechnungen%rowtype;
  f public.commons_kassa_fassungen%rowtype;
  v_dabei boolean;
  v_cent bigint;
  v_fehlen integer;
begin
  select * into a from public.commons_kassa_abrechnungen where id = p_abrechnung for update;
  if not found or p_person is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  select true into v_dabei from public.commons_kassa_mitglieder
   where kassa = a.kassa and person = p_person and stand = 'dabei' for share;
  if v_dabei is null then
    perform public.commons_kassa_halt('commons_kassa_unbekannt',
      'Diese Abrechnung gibt es nicht, oder du bist in dieser Kassa nicht dabei.', 'Die Kassa neu laden.');
  end if;
  if a.status <> 'abgeschlossen' then
    perform public.commons_kassa_halt('commons_kassa_nicht_abgeschlossen',
      'Den Erhalt bestaetigst du, wenn alle die Aufteilung unterschrieben haben.', 'Neu laden.');
  end if;
  select * into f from public.commons_kassa_fassungen where abrechnung = a.id and nr = a.fassung;
  if p_fassung is null or p_pruefsumme is null or p_fassung <> a.fassung or p_pruefsumme <> f.pruefsumme then
    perform public.commons_kassa_halt('commons_kassa_veraltet',
      'Die Abrechnung wurde geaendert, seit du sie geoeffnet hast.', 'Neu laden und noch einmal bestaetigen.');
  end if;
  if f.inhalt->>'erklaerung' is distinct from 'v2' then
    perform public.commons_kassa_halt('commons_kassa_erhalten_alt',
      'Bei dieser Abrechnung war der Erhalt schon Teil der Unterschrift.', 'Nichts weiter.');
  end if;
  select (x->>'cent')::bigint into v_cent from jsonb_array_elements(f.inhalt->'posten') x
   where x->>'art' = 'mitglied' and x->>'person' = p_person::text limit 1;
  if v_cent is null then
    perform public.commons_kassa_halt('commons_kassa_kein_anteil',
      'Du hast in dieser Abrechnung keinen eigenen Anteil.', 'Nichts weiter.');
  end if;
  if exists (select 1 from public.commons_kassa_erhalten e where e.abrechnung = a.id and e.fassung = a.fassung and e.person = p_person) then
    perform public.commons_kassa_halt('commons_kassa_schon_erhalten',
      'Du hast den Erhalt schon bestaetigt.', 'Nichts weiter; neu laden zeigt den Stand.');
  end if;

  perform set_config('commons.kassa_weg', 'abrechnung:' || a.id::text, true);
  insert into public.commons_kassa_erhalten (abrechnung, fassung, person, pruefsumme, cent, sitzung)
  values (a.id, a.fassung, p_person, f.pruefsumme, v_cent, p_sitzung);
  insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
  values (a.kassa, a.id, 'erhalten', p_person, jsonb_build_object('nr', a.fassung));
  perform set_config('commons.kassa_weg', v_marke, true);

  select count(*) into v_fehlen from jsonb_array_elements(f.inhalt->'posten') x
   where x->>'art' = 'mitglied'
     and not exists (select 1 from public.commons_kassa_erhalten e
                      where e.abrechnung = a.id and e.fassung = a.fassung and e.person = (x->>'person')::uuid);
  return jsonb_build_object('cent', v_cent, 'fehlen', v_fehlen);
end $$;

revoke all on function public.commons_kassa_erhalten_bestaetigen(uuid, uuid, integer, text, uuid) from public, anon, authenticated;
create or replace function public.commons_kassa_regel_ok(r jsonb, p_programm text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  c_kennung constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  c_ganz constant text := '^[0-9]{1,11}$';
  c_unsichtbar constant text := '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]';
  p jsonb;
  v_summe bigint := 0;
  v_leute text[] := array[]::text[];
  v_schluessel text;
begin
  if r is null then return true; end if;
  if jsonb_typeof(r) <> 'object' or pg_column_size(r) > 16384 then return false; end if;
  for v_schluessel in select jsonb_object_keys(r) loop
    if not (v_schluessel = any (array['v', 'modus', 'posten', 'mitnehmen', 'betrag_cent', 'ab', 'von', 'am', 'schritte'])) then return false; end if;
  end loop;
  if coalesce(r->>'v', '') <> '1' or jsonb_typeof(r->'v') <> 'number' then return false; end if;
  if coalesce(r->>'modus', '') not in ('prozent', 'betrag', 'stufen') then return false; end if;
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
  if r->>'modus' = 'stufen' then
    if jsonb_array_length(r->'posten') <> 0 then return false; end if;
    if jsonb_typeof(r->'schritte') is distinct from 'array' or jsonb_array_length(r->'schritte') not between 1 and 30 then return false; end if;
    if exists (select 1 from jsonb_path_query(r->'schritte', 'strict $.**') x
                where jsonb_typeof(x) = 'string' and (char_length(x #>> '{}') > 120 or (x #>> '{}') ~ c_unsichtbar)) then return false; end if;
    return true;
  end if;
  if r ? 'schritte' then return false; end if;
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
