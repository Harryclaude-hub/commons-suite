

do $$
declare
  n integer;
begin
  select count(*) into n from (
    select m.projekt
      from public.commons_projekt_mitglieder m
     where m.rolle = 'inhaber' and m.stand = 'dabei'
     group by m.projekt
    having count(*) > 1
  ) d;
  if n > 0 then
    raise exception using
      message = 'COMMONS 043 abgebrochen: In ' || n || case when n = 1 then ' Projekt sind' else ' Projekten sind' end
        || ' gleichzeitig mehrere Inhaber dabei. Es wurde nichts eingespielt, die Datenbank ist unveraendert.',
      detail = 'Warum: Ab 043 gilt genau ein Inhaber je Projekt, sonst ist die Nachfolge nicht eindeutig. '
        || 'Wer Inhaber bleibt, entscheidet ein Mensch, nicht diese Wanderung.',
      hint = 'Was tun: diese Meldung an Claude geben. Nachsehen mit: select projekt, person, antwort_am '
        || 'from public.commons_projekt_mitglieder where rolle = ''inhaber'' and stand = ''dabei'' order by projekt, antwort_am;';
  end if;
end
$$;

create or replace function public.commons_kassa_halt(p_kennwert text, p_warum text, p_tun text)
returns void
language plpgsql
set search_path = public
as $$
begin
  raise exception using message = p_kennwert, detail = 'Warum: ' || p_warum, hint = 'Was tun: ' || p_tun;
end $$;

revoke all on function public.commons_kassa_halt(text, text, text) from public, anon, authenticated;
create table if not exists public.commons_kassen (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 80
                   and name !~ '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]'),
  beschreibung   text not null default '' check (char_length(beschreibung) <= 2000),
  waehrung       text not null default 'EUR' check (waehrung = 'EUR'),
  vorlage        jsonb not null default '[]'::jsonb
                   check (jsonb_typeof(vorlage) = 'array' and pg_column_size(vorlage) <= 16384),
  erstellt_von   uuid,
  erstellt_am    timestamptz not null default now(),
  geaendert_am   timestamptz not null default now(),
  archiviert_am  timestamptz
);
create table if not exists public.commons_kassa_mitglieder (
  kassa           uuid not null references public.commons_kassen(id) on delete restrict,
  person          uuid not null references public.commons_profiles(id) on delete cascade,
  rolle           text not null check (rolle in ('inhaber', 'chef', 'mitarbeiter')),
  stand           text not null check (stand in ('eingeladen', 'dabei', 'abgelehnt', 'ausgetreten', 'entfernt')),
  eingeladen_von  uuid references public.commons_profiles(id) on delete set null,
  eingeladen_am   timestamptz not null default now(),
  antwort_am      timestamptz,
  dabei_seit      timestamptz,
  primary key (kassa, person),
  constraint commons_kassa_mitglieder_dabei_seit check (stand <> 'dabei' or dabei_seit is not null),
  constraint commons_kassa_mitglieder_inhaber_dabei check (rolle <> 'inhaber' or stand = 'dabei')
);
create table if not exists public.commons_kassa_abrechnungen (
  id                uuid primary key default gen_random_uuid(),
  kassa             uuid not null references public.commons_kassen(id) on delete restrict,
  monat             text not null check (monat ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  titel             text not null default '' check (char_length(titel) <= 80
                      and titel !~ '[\x01-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]'),
  status            text not null default 'entwurf'
                      check (status in ('entwurf', 'zur_unterschrift', 'abgeschlossen', 'verworfen')),
  fassung           integer not null default 0 check (fassung >= 0),
  erstellt_von      uuid,
  erstellt_am       timestamptz not null default now(),
  geaendert_am      timestamptz not null default now(),
  abgeschlossen_am  timestamptz,
  constraint commons_kassa_abrechnungen_abschluss check ((status = 'abgeschlossen') = (abgeschlossen_am is not null)),
  constraint commons_kassa_abrechnungen_mit_fassung check (status in ('entwurf', 'verworfen') or fassung >= 1)
);
create table if not exists public.commons_kassa_fassungen (
  abrechnung      uuid not null references public.commons_kassa_abrechnungen(id) on delete restrict,
  nr              integer not null check (nr >= 1),
  inhalt          jsonb not null check (jsonb_typeof(inhalt) = 'object' and pg_column_size(inhalt) <= 65536),
  pruefsumme      text not null check (pruefsumme ~ '^[0-9a-f]{64}$'),
  einnahmen_cent  bigint not null check (einnahmen_cent between 1 and 10000000000),
  offen_cent      bigint not null check (offen_cent >= 0 and offen_cent <= einnahmen_cent),
  von             uuid,
  grund           text not null default '' check (char_length(grund) <= 300),
  am              timestamptz not null default now(),
  primary key (abrechnung, nr),
  constraint commons_kassa_fassungen_mit_pruefsumme unique (abrechnung, nr, pruefsumme),
  constraint commons_kassa_fassungen_pruefsumme_echt
    check (pruefsumme = encode(sha256(convert_to(inhalt::text, 'UTF8')), 'hex')),
  constraint commons_kassa_fassungen_inhalt_passt check (
    (inhalt->>'abrechnung') is not distinct from abrechnung::text
    and (inhalt->>'fassung') is not distinct from nr::text
    and (inhalt->>'einnahmen') is not distinct from einnahmen_cent::text
    and (inhalt->>'offen') is not distinct from offen_cent::text)
);
create table if not exists public.commons_kassa_unterschriften (
  abrechnung  uuid not null,
  fassung     integer not null,
  person      uuid not null,
  pruefsumme  text not null check (pruefsumme ~ '^[0-9a-f]{64}$'),
  erklaerung  text not null check (erklaerung in ('erhalten_und_gerecht', 'gerecht')),
  sitzung     uuid,
  am          timestamptz not null default now(),
  primary key (abrechnung, fassung, person),
  constraint commons_kassa_unterschriften_fassung_fkey foreign key (abrechnung, fassung, pruefsumme)
    references public.commons_kassa_fassungen (abrechnung, nr, pruefsumme) on delete restrict
);
create table if not exists public.commons_kassa_verlauf (
  id           uuid primary key default gen_random_uuid(),
  kassa        uuid not null references public.commons_kassen(id) on delete restrict,
  abrechnung   uuid references public.commons_kassa_abrechnungen(id) on delete restrict,
  art          text not null check (art in ('angelegt', 'geaendert', 'eingeladen', 'beigetreten', 'abgelehnt',
                 'rolle', 'entfernt', 'ausgetreten', 'nachfolge', 'uebergeben', 'archiviert', 'wiederhergestellt',
                 'abrechnung', 'fassung', 'freigegeben', 'zurueckgezogen', 'unterschrieben', 'abgeschlossen',
                 'geoeffnet', 'verworfen', 'einwand')),
  von          uuid,
  ziel         uuid,
  details      jsonb check (details is null or (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2048)),
  am           timestamptz not null default now(),
  gemeldet_am  timestamptz
);
create table if not exists public.commons_kassa_erinnerung (
  abrechnung  uuid not null,
  fassung     integer not null,
  person      uuid not null references public.commons_profiles(id) on delete cascade,
  anzahl      smallint not null default 0 check (anzahl between 0 and 7),
  zuletzt_am  timestamptz,
  primary key (abrechnung, fassung, person),
  constraint commons_kassa_erinnerung_fassung_fkey foreign key (abrechnung, fassung)
    references public.commons_kassa_fassungen (abrechnung, nr) on delete restrict
);

create unique index if not exists commons_kassa_ein_inhaber
  on public.commons_kassa_mitglieder (kassa) where rolle = 'inhaber' and stand = 'dabei';
create index if not exists commons_kassa_mitglieder_person_idx on public.commons_kassa_mitglieder (person, stand);
create index if not exists commons_kassa_mitglieder_eingeladen_von_idx on public.commons_kassa_mitglieder (eingeladen_von);
create index if not exists commons_kassa_abrechnungen_kassa_idx on public.commons_kassa_abrechnungen (kassa, monat);
create unique index if not exists commons_kassa_abrechnung_einmal
  on public.commons_kassa_abrechnungen (kassa, monat, titel) where status <> 'verworfen';
create index if not exists commons_kassa_unterschriften_fassung_idx
  on public.commons_kassa_unterschriften (abrechnung, fassung, pruefsumme);
create index if not exists commons_kassa_unterschriften_person_idx on public.commons_kassa_unterschriften (person);
create index if not exists commons_kassa_verlauf_kassa_idx on public.commons_kassa_verlauf (kassa, am desc);
create index if not exists commons_kassa_verlauf_abrechnung_idx on public.commons_kassa_verlauf (abrechnung);
create index if not exists commons_kassa_verlauf_offen_idx on public.commons_kassa_verlauf (am)
  where gemeldet_am is null and art in ('nachfolge', 'archiviert');
create index if not exists commons_kassa_verlauf_einwand_von on public.commons_kassa_verlauf (von) where art = 'einwand';
create index if not exists commons_kassa_erinnerung_person_idx on public.commons_kassa_erinnerung (person);

alter table public.commons_kassen enable row level security;
alter table public.commons_kassa_mitglieder enable row level security;
alter table public.commons_kassa_abrechnungen enable row level security;
alter table public.commons_kassa_fassungen enable row level security;
alter table public.commons_kassa_unterschriften enable row level security;
alter table public.commons_kassa_verlauf enable row level security;
alter table public.commons_kassa_erinnerung enable row level security;
revoke all on table public.commons_kassen from anon, authenticated;
revoke all on table public.commons_kassa_mitglieder from anon, authenticated;
revoke all on table public.commons_kassa_abrechnungen from anon, authenticated;
revoke all on table public.commons_kassa_fassungen from anon, authenticated;
revoke all on table public.commons_kassa_unterschriften from anon, authenticated;
revoke all on table public.commons_kassa_verlauf from anon, authenticated;
revoke all on table public.commons_kassa_erinnerung from anon, authenticated;
create or replace function public.commons_kassa_unveraenderlich()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(current_setting('commons.kassa_weg', true), '') = 'abrechnung:' || new.abrechnung::text then
      return new;
    end if;
    perform public.commons_kassa_halt('commons_kassa_nur_ueber_funktion',
      'Fassungen und Unterschriften entstehen nur ueber commons_kassa_fassung_neu, commons_kassa_unterschreiben und '
        || 'commons_kassa_wieder_oeffnen. Nur dort sind Rolle, Rechnung und Pruefsumme geprueft.',
      'Die SQL-Funktion rufen, nicht in die Tabelle schreiben.');
  end if;
  perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
    'Eine Fassung oder Unterschrift ist ein Nachweis fuer alle in der Kassa. Sie wird nie geaendert und nie geloescht.',
    'Eine Aenderung ist immer eine neue Fassung ueber commons_kassa_fassung_neu.');
  return null;
end $$;

revoke all on function public.commons_kassa_unveraenderlich() from public, anon, authenticated;

drop trigger if exists commons_kassa_fassung_fest on public.commons_kassa_fassungen;
create trigger commons_kassa_fassung_fest
  before insert or update or delete on public.commons_kassa_fassungen
  for each row execute function public.commons_kassa_unveraenderlich();
drop trigger if exists commons_kassa_fassung_nie_leeren on public.commons_kassa_fassungen;
create trigger commons_kassa_fassung_nie_leeren
  before truncate on public.commons_kassa_fassungen
  for each statement execute function public.commons_kassa_unveraenderlich();

drop trigger if exists commons_kassa_unterschrift_fest on public.commons_kassa_unterschriften;
create trigger commons_kassa_unterschrift_fest
  before insert or update or delete on public.commons_kassa_unterschriften
  for each row execute function public.commons_kassa_unveraenderlich();
drop trigger if exists commons_kassa_unterschrift_nie_leeren on public.commons_kassa_unterschriften;
create trigger commons_kassa_unterschrift_nie_leeren
  before truncate on public.commons_kassa_unterschriften
  for each statement execute function public.commons_kassa_unveraenderlich();
create or replace function public.commons_kassa_verlauf_schutz()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.id = old.id and new.kassa = old.kassa and new.abrechnung is not distinct from old.abrechnung
     and new.art = old.art and new.von is not distinct from old.von and new.ziel is not distinct from old.ziel
     and new.details is not distinct from old.details and new.am = old.am
     and old.gemeldet_am is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.art = 'einwand'
     and coalesce(current_setting('commons.kassa_weg', true), '') = 'konto:' || old.von::text
     and new.id = old.id and new.kassa = old.kassa and new.abrechnung is not distinct from old.abrechnung
     and new.art = old.art and new.von is not distinct from old.von and new.ziel is not distinct from old.ziel
     and new.am = old.am and new.gemeldet_am is not distinct from old.gemeldet_am
     and new.details is not distinct from ((old.details - 'text') || '{"text_weg": true}'::jsonb) then
    return new;
  end if;
  perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
    'Der Verlauf einer Kassa ist fuer alle Mitglieder der Nachweis, was geschah. Er wird nie geaendert und nie geloescht.',
    'Nur gemeldet_am einmal setzen; alles andere als neuen Eintrag schreiben.');
  return null;
end $$;

revoke all on function public.commons_kassa_verlauf_schutz() from public, anon, authenticated;

drop trigger if exists commons_kassa_verlauf_fest on public.commons_kassa_verlauf;
create trigger commons_kassa_verlauf_fest
  before update or delete on public.commons_kassa_verlauf
  for each row execute function public.commons_kassa_verlauf_schutz();
drop trigger if exists commons_kassa_verlauf_nie_leeren on public.commons_kassa_verlauf;
create trigger commons_kassa_verlauf_nie_leeren
  before truncate on public.commons_kassa_verlauf
  for each statement execute function public.commons_kassa_verlauf_schutz();
create or replace function public.commons_kassa_abrechnung_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Eine Abrechnung wird nie geloescht, sie ist Teil des Nachweises fuer alle in der Kassa.',
      'Verwerfen statt loeschen (status = verworfen); sie bleibt sichtbar.');
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'entwurf' or new.fassung <> 0 or new.abgeschlossen_am is not null then
      perform public.commons_kassa_halt('commons_kassa_nur_ueber_funktion',
        'Eine neue Abrechnung beginnt immer als Entwurf ohne Fassung.',
        'Ohne status, fassung und abgeschlossen_am anlegen, dann commons_kassa_fassung_neu rufen.');
    end if;
    if exists (select 1 from public.commons_kassen k where k.id = new.kassa and k.archiviert_am is not null) then
      perform public.commons_kassa_halt('commons_kassa_archiviert',
        'Diese Kassa ist archiviert und nur noch lesbar.',
        'Der Inhaber stellt sie zuerst wieder her.');
    end if;
    return new;
  end if;

  if new.id <> old.id or new.kassa <> old.kassa or new.erstellt_am <> old.erstellt_am
     or new.erstellt_von is distinct from old.erstellt_von then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Zu welcher Kassa eine Abrechnung gehoert und wer sie angelegt hat, aendert sich nie.',
      'Eine neue Abrechnung anlegen.');
  end if;
  if coalesce(current_setting('commons.kassa_weg', true), '') = 'abrechnung:' || old.id::text then
    return new;
  end if;
  if exists (select 1 from public.commons_kassen k where k.id = new.kassa and k.archiviert_am is not null) then
    perform public.commons_kassa_halt('commons_kassa_archiviert',
      'Diese Kassa ist archiviert und nur noch lesbar.',
      'Der Inhaber stellt sie zuerst wieder her.');
  end if;
  if new.fassung <> old.fassung or new.abgeschlossen_am is distinct from old.abgeschlossen_am
     or (new.status <> old.status and not (new.status = 'verworfen' and old.status in ('entwurf', 'zur_unterschrift'))) then
    perform public.commons_kassa_halt('commons_kassa_nur_ueber_funktion',
      'Fassung, Freigabe und Abschluss setzen nur die SQL-Funktionen, damit Rechnung und Unterschriften immer geprueft sind.',
      'commons_kassa_fassung_neu, commons_kassa_unterschreiben oder commons_kassa_wieder_oeffnen rufen.');
  end if;
  if (new.monat <> old.monat or new.titel <> old.titel) and (old.fassung > 0 or old.status <> 'entwurf') then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Monat und Titel stehen schon in einer Fassung. Sie zu aendern, wuerde den Nachweis verfaelschen.',
      'Diese Abrechnung verwerfen und eine neue anlegen.');
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_abrechnung_regeln() from public, anon, authenticated;

drop trigger if exists commons_kassa_abrechnung_regeln on public.commons_kassa_abrechnungen;
create trigger commons_kassa_abrechnung_regeln
  before insert or update or delete on public.commons_kassa_abrechnungen
  for each row execute function public.commons_kassa_abrechnung_regeln();
drop trigger if exists commons_kassa_abrechnung_nie_leeren on public.commons_kassa_abrechnungen;
create trigger commons_kassa_abrechnung_nie_leeren
  before truncate on public.commons_kassa_abrechnungen
  for each statement execute function public.commons_kassa_abrechnung_regeln();
create or replace function public.commons_kassa_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'TRUNCATE' then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Kassen werden nie geleert, sie sind der Nachweis fuer alle Mitglieder.',
      'Archivieren statt loeschen.');
  end if;
  if new.id <> old.id then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Die Kennung einer Kassa aendert sich nie.', 'Nichts; das ist ein Fehler im Code.');
  end if;
  if old.archiviert_am is not null and new.archiviert_am is null
     and not exists (select 1 from public.commons_kassa_mitglieder m
                      where m.kassa = new.id and m.rolle = 'inhaber' and m.stand = 'dabei') then
    perform public.commons_kassa_halt('commons_kassa_ohne_inhaber',
      'In dieser Kassa ist niemand mehr dabei. Sie bleibt archiviert, damit der Nachweis erhalten bleibt.',
      'Eine neue Kassa anlegen.');
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_regeln() from public, anon, authenticated;

drop trigger if exists commons_kassa_regeln on public.commons_kassen;
create trigger commons_kassa_regeln
  before update on public.commons_kassen
  for each row execute function public.commons_kassa_regeln();
drop trigger if exists commons_kassa_nie_leeren on public.commons_kassen;
create trigger commons_kassa_nie_leeren
  before truncate on public.commons_kassen
  for each statement execute function public.commons_kassa_regeln();
create or replace function public.commons_kassa_mitglied_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_weg boolean := coalesce(current_setting('commons.inhaber_weg', true), '') = 'kassa:' || new.kassa::text;
  v_archiv boolean;
begin
  select k.archiviert_am is not null into v_archiv from public.commons_kassen k where k.id = new.kassa;

  if tg_op = 'INSERT' then
    if new.rolle = 'inhaber' and (new.stand <> 'dabei' or (not v_weg and exists (
         select 1 from public.commons_kassa_mitglieder m where m.kassa = new.kassa))) then
      perform public.commons_kassa_halt('commons_kassa_rolle',
        'Inhaber wird man nur beim Anlegen der Kassa, durch Uebergabe oder durch Nachfolge, nie durch eine Einladung.',
        'Als Chef oder Mitarbeiter einladen; der Inhaber kann spaeter an einen Chef uebergeben.');
    end if;
    if new.stand in ('eingeladen', 'dabei') and coalesce(v_archiv, false) then
      perform public.commons_kassa_halt('commons_kassa_archiviert',
        'Diese Kassa ist archiviert und nur noch lesbar.', 'Der Inhaber stellt sie zuerst wieder her.');
    end if;
    new.dabei_seit := case when new.stand = 'dabei' then now() end;
    return new;
  end if;

  if new.kassa <> old.kassa or new.person <> old.person then
    perform public.commons_kassa_halt('commons_kassa_unveraenderlich',
      'Eine Mitgliedschaft wandert nicht in eine andere Kassa oder zu einer anderen Person.',
      'Neu einladen.');
  end if;
  if old.rolle = 'inhaber' and old.stand = 'dabei' and new.stand <> 'dabei' then
    new.rolle := 'mitarbeiter';
  elsif new.rolle is distinct from old.rolle and (old.rolle = 'inhaber' or new.rolle = 'inhaber') and not v_weg then
    perform public.commons_kassa_halt('commons_kassa_rolle',
      'Die Rolle Inhaber wechselt nur ueber die Uebergabe oder die Nachfolge, damit es immer genau einen Inhaber gibt.',
      'commons_inhaber_uebergeben rufen (nur an einen Chef).');
  end if;
  if new.stand <> old.stand and new.stand in ('eingeladen', 'dabei') and coalesce(v_archiv, false) then
    perform public.commons_kassa_halt('commons_kassa_archiviert',
      'Diese Kassa ist archiviert und nur noch lesbar.', 'Der Inhaber stellt sie zuerst wieder her.');
  end if;
  if new.stand = 'dabei' and old.stand <> 'dabei' then
    new.dabei_seit := now();
  else
    new.dabei_seit := old.dabei_seit;
  end if;
  return new;
end $$;

revoke all on function public.commons_kassa_mitglied_regeln() from public, anon, authenticated;

drop trigger if exists commons_kassa_mitglied_regeln on public.commons_kassa_mitglieder;
create trigger commons_kassa_mitglied_regeln
  before insert or update of kassa, person, rolle, stand, dabei_seit on public.commons_kassa_mitglieder
  for each row execute function public.commons_kassa_mitglied_regeln();
create or replace function public.commons_projekt_mitglied_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_weg boolean := coalesce(current_setting('commons.inhaber_weg', true), '') = 'projekt:' || new.projekt::text;
begin
  if tg_op = 'INSERT' then
    if new.rolle = 'inhaber' and (new.stand <> 'dabei' or (not v_weg and exists (
         select 1 from public.commons_projekt_mitglieder m where m.projekt = new.projekt))) then
      perform public.commons_kassa_halt('commons_projekt_rolle',
        'Inhaber eines Projekts wird man nur beim Anlegen, durch Uebergabe oder durch Nachfolge, nie durch eine Einladung.',
        'Als Chef oder Mitarbeiter einladen.');
    end if;
    return new;
  end if;
  if old.rolle = 'inhaber' and old.stand = 'dabei' and new.stand <> 'dabei' then
    new.rolle := 'mitarbeiter';
  elsif new.rolle is distinct from old.rolle and (old.rolle = 'inhaber' or new.rolle = 'inhaber') and not v_weg then
    perform public.commons_kassa_halt('commons_projekt_rolle',
      'Die Rolle Inhaber wechselt nur ueber die Uebergabe oder die Nachfolge, damit es immer genau einen Inhaber gibt.',
      'commons_inhaber_uebergeben rufen (nur an einen Chef).');
  end if;
  return new;
end $$;

revoke all on function public.commons_projekt_mitglied_regeln() from public, anon, authenticated;

drop trigger if exists commons_projekt_mitglied_regeln on public.commons_projekt_mitglieder;
create trigger commons_projekt_mitglied_regeln
  before insert or update of rolle, stand on public.commons_projekt_mitglieder
  for each row execute function public.commons_projekt_mitglied_regeln();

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
  if v_einnahmen < 1 or v_einnahmen > 10000000000 then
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
  v_soll := case when exists (select 1 from jsonb_array_elements(f.inhalt->'posten') x
                               where x->>'art' = 'mitglied' and x->>'person' = p_person::text)
                 then 'erhalten_und_gerecht' else 'gerecht' end;
  if p_erklaerung is distinct from v_soll then
    perform public.commons_kassa_halt('commons_kassa_erklaerung',
      'Die Erklaerung passt nicht zu dir: mit eigenem Anteil bestaetigst du Erhalt und Aufteilung, ohne Anteil nur die Aufteilung.',
      'Neu laden und die angezeigte Erklaerung bestaetigen.');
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
create or replace function public.commons_kassa_wieder_oeffnen(p_abrechnung uuid, p_von uuid, p_grund text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.kassa_weg', true), '');
  a public.commons_kassa_abrechnungen%rowtype;
  f public.commons_kassa_fassungen%rowtype;
  v_archiv timestamptz;
  v_rolle text;
  v_grund text := btrim(coalesce(p_grund, ''));
  v_unter jsonb;
  v_inhalt jsonb;
  v_nr integer;
  v_summe text;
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
      'Wieder oeffnen duerfen nur Inhaber und Chefs.', 'Einen Chef bitten.');
  end if;
  if a.status <> 'abgeschlossen' then
    perform public.commons_kassa_halt('commons_kassa_nicht_abgeschlossen',
      'Wieder oeffnen geht nur bei einer abgeschlossenen Abrechnung; diese ist noch offen.',
      'Einfach bearbeiten und neu speichern.');
  end if;
  if char_length(v_grund) < 1 or char_length(v_grund) > 300
     or v_grund ~ '[\x01-\x09\x0b-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]' then
    perform public.commons_kassa_halt('commons_kassa_grund_fehlt',
      'Wer eine abgeschlossene Abrechnung wieder oeffnet, macht alle Unterschriften ungueltig. Alle sollen lesen, warum.',
      'Einen Grund eintragen, hoechstens 300 Zeichen.');
  end if;

  select * into f from public.commons_kassa_fassungen where abrechnung = a.id and nr = a.fassung;
  select coalesce(jsonb_agg(to_jsonb(m.person::text) order by m.person), '[]'::jsonb) into v_unter
    from public.commons_kassa_mitglieder m where m.kassa = a.kassa and m.stand = 'dabei';
  v_nr := a.fassung + 1;
  v_inhalt := f.inhalt || jsonb_build_object('fassung', v_nr, 'unterzeichner', v_unter);
  v_summe := encode(sha256(convert_to(v_inhalt::text, 'UTF8')), 'hex');

  perform set_config('commons.kassa_weg', 'abrechnung:' || a.id::text, true);
  insert into public.commons_kassa_fassungen (abrechnung, nr, inhalt, pruefsumme, einnahmen_cent, offen_cent, von, grund)
  values (a.id, v_nr, v_inhalt, v_summe, f.einnahmen_cent, f.offen_cent, p_von, v_grund);
  update public.commons_kassa_abrechnungen
     set fassung = v_nr, status = 'entwurf', abgeschlossen_am = null, geaendert_am = now()
   where id = a.id;
  insert into public.commons_kassa_verlauf (kassa, abrechnung, art, von, details)
  values (a.kassa, a.id, 'geoeffnet', p_von, jsonb_build_object('nr_alt', a.fassung, 'nr', v_nr, 'grund', v_grund));
  perform set_config('commons.kassa_weg', v_marke, true);
  return jsonb_build_object('nr', v_nr, 'pruefsumme', v_summe);
end $$;

revoke all on function public.commons_kassa_wieder_oeffnen(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.commons_nachfolge(p_art text, p_id uuid, p_ohne uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.inhaber_weg', true), '');
  v_neu uuid;
  v_kandidat uuid;
  v_geloescht timestamptz;
  v_zurueck integer := 0;
begin
  if p_art = 'kassa' then
    perform 1 from public.commons_kassen where id = p_id for update;
    if not found then return null; end if;
    perform set_config('commons.inhaber_weg', 'kassa:' || p_id::text, true);
    update public.commons_kassa_mitglieder set rolle = 'mitarbeiter'
     where kassa = p_id and person = p_ohne and rolle = 'inhaber';
    if exists (select 1 from public.commons_kassa_mitglieder
                where kassa = p_id and rolle = 'inhaber' and stand = 'dabei') then
      perform set_config('commons.inhaber_weg', v_marke, true);
      return null;
    end if;
    for v_kandidat in
      select m.person from public.commons_kassa_mitglieder m
       where m.kassa = p_id and m.stand = 'dabei' and m.person is distinct from p_ohne
       order by (m.rolle = 'chef') desc, m.dabei_seit asc nulls last, m.eingeladen_am asc, m.person asc
    loop
      update public.commons_kassa_mitglieder set rolle = 'inhaber'
       where kassa = p_id and person = v_kandidat and stand = 'dabei';
      if found then v_neu := v_kandidat; exit; end if;
    end loop;
    if v_neu is null then
      update public.commons_kassa_mitglieder set stand = 'entfernt', antwort_am = now()
       where kassa = p_id and stand = 'eingeladen';
      get diagnostics v_zurueck = row_count;
      update public.commons_kassen set archiviert_am = coalesce(archiviert_am, now()), geaendert_am = now() where id = p_id;
      insert into public.commons_kassa_verlauf (kassa, art, von, details)
      values (p_id, 'archiviert', p_ohne, jsonb_build_object('grund', 'niemand_mehr_dabei', 'einladungen_zurueck', v_zurueck));
    else
      update public.commons_kassen set geaendert_am = now() where id = p_id;
      insert into public.commons_kassa_verlauf (kassa, art, von, ziel) values (p_id, 'nachfolge', p_ohne, v_neu);
    end if;
    perform set_config('commons.inhaber_weg', v_marke, true);
    return v_neu;

  elsif p_art = 'projekt' then
    select geloescht_am into v_geloescht from public.commons_projekte where id = p_id for update;
    if not found then return null; end if;
    perform set_config('commons.inhaber_weg', 'projekt:' || p_id::text, true);
    update public.commons_projekt_mitglieder set rolle = 'mitarbeiter'
     where projekt = p_id and person = p_ohne and rolle = 'inhaber';
    if exists (select 1 from public.commons_projekt_mitglieder
                where projekt = p_id and rolle = 'inhaber' and stand = 'dabei') then
      perform set_config('commons.inhaber_weg', v_marke, true);
      return null;
    end if;
    if v_geloescht is null then
      for v_kandidat in
        select m.person from public.commons_projekt_mitglieder m
         where m.projekt = p_id and m.stand = 'dabei' and m.person is distinct from p_ohne
         order by (m.rolle = 'chef') desc, m.antwort_am asc nulls last, m.eingeladen_am asc, m.person asc
      loop
        update public.commons_projekt_mitglieder set rolle = 'inhaber'
         where projekt = p_id and person = v_kandidat and stand = 'dabei';
        if found then v_neu := v_kandidat; exit; end if;
      end loop;
    end if;
    if v_neu is not null then
      update public.commons_projekte set inhaber = v_neu, nachfolge_am = now(), nachfolge_gemeldet_am = null
       where id = p_id;
    elsif v_geloescht is null then
      update public.commons_projekt_mitglieder set stand = 'ausgetreten', antwort_am = now()
       where projekt = p_id and stand = 'eingeladen';
      update public.commons_projekte set inhaber = null, archiviert_am = coalesce(archiviert_am, now()) where id = p_id;
    else
      update public.commons_projekte set inhaber = null where id = p_id and inhaber is not distinct from p_ohne;
    end if;
    perform set_config('commons.inhaber_weg', v_marke, true);
    return v_neu;
  end if;

  perform public.commons_kassa_halt('commons_nachfolge_art',
    'commons_nachfolge kennt nur kassa und projekt.', 'Nichts; das ist ein Fehler im Code.');
  return null;
end $$;

revoke all on function public.commons_nachfolge(text, uuid, uuid) from public, anon, authenticated;
create or replace function public.commons_inhaber_uebergeben(p_art text, p_id uuid, p_von uuid, p_an uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marke text := coalesce(current_setting('commons.inhaber_weg', true), '');
  v_rolle text;
begin
  if p_art not in ('kassa', 'projekt') or p_art is null then
    perform public.commons_kassa_halt('commons_nachfolge_art',
      'commons_inhaber_uebergeben kennt nur kassa und projekt.', 'Nichts; das ist ein Fehler im Code.');
  end if;
  if p_von is null or p_an is null or p_von = p_an then
    perform public.commons_kassa_halt('commons_uebergabe_form',
      'Uebergeben geht nur an eine andere Person.', 'Einen Chef auswaehlen.');
  end if;

  if p_art = 'kassa' then
    perform 1 from public.commons_kassen where id = p_id for update;
    if not found then
      perform public.commons_kassa_halt('commons_uebergabe_unbekannt',
        'Diese Kassa gibt es nicht, oder du bist nicht dabei.', 'Neu laden.');
    end if;
    if exists (select 1 from public.commons_kassen where id = p_id and archiviert_am is not null) then
      perform public.commons_kassa_halt('commons_kassa_archiviert',
        'Diese Kassa ist archiviert und nur noch lesbar, auch die Rolle Inhaber wechselt nicht mehr.',
        'Der Inhaber stellt sie zuerst wieder her.');
    end if;
    if not exists (select 1 from public.commons_kassa_mitglieder
                    where kassa = p_id and person = p_von and rolle = 'inhaber' and stand = 'dabei') then
      perform public.commons_kassa_halt('commons_uebergabe_nicht_inhaber',
        'Uebergeben kann nur der Inhaber.', 'Den Inhaber bitten.');
    end if;
    select rolle into v_rolle from public.commons_kassa_mitglieder
     where kassa = p_id and person = p_an and stand = 'dabei' for update;
  else
    perform 1 from public.commons_projekte where id = p_id and geloescht_am is null for update;
    if not found then
      perform public.commons_kassa_halt('commons_uebergabe_unbekannt',
        'Dieses Projekt gibt es nicht, oder du bist nicht dabei.', 'Neu laden.');
    end if;
    if not exists (select 1 from public.commons_projekt_mitglieder
                    where projekt = p_id and person = p_von and rolle = 'inhaber' and stand = 'dabei') then
      perform public.commons_kassa_halt('commons_uebergabe_nicht_inhaber',
        'Uebergeben kann nur der Inhaber.', 'Den Inhaber bitten.');
    end if;
    select rolle into v_rolle from public.commons_projekt_mitglieder
     where projekt = p_id and person = p_an and stand = 'dabei' for update;
  end if;
  if v_rolle is null then
    perform public.commons_kassa_halt('commons_uebergabe_unbekannt',
      'Diese Person ist nicht dabei.', 'Neu laden und einen Chef auswaehlen, der dabei ist.');
  end if;
  if v_rolle <> 'chef' then
    perform public.commons_kassa_halt('commons_uebergabe_nur_an_chef',
      'Inhaber kann nur ein Chef werden. So bekommt niemand ueberraschend alle Rechte, dem vorher nichts zugetraut war.',
      'Die Person zuerst zum Chef machen, dann uebergeben.');
  end if;

  if p_art = 'kassa' then
    perform set_config('commons.inhaber_weg', 'kassa:' || p_id::text, true);
    update public.commons_kassa_mitglieder set rolle = 'chef' where kassa = p_id and person = p_von;
    update public.commons_kassa_mitglieder set rolle = 'inhaber' where kassa = p_id and person = p_an;
    update public.commons_kassen set geaendert_am = now() where id = p_id;
    insert into public.commons_kassa_verlauf (kassa, art, von, ziel) values (p_id, 'uebergeben', p_von, p_an);
  else
    perform set_config('commons.inhaber_weg', 'projekt:' || p_id::text, true);
    update public.commons_projekt_mitglieder set rolle = 'chef' where projekt = p_id and person = p_von;
    update public.commons_projekt_mitglieder set rolle = 'inhaber' where projekt = p_id and person = p_an;
    update public.commons_projekte set inhaber = p_an, nachfolge_gemeldet_am = coalesce(nachfolge_gemeldet_am, now())
     where id = p_id;
  end if;
  perform set_config('commons.inhaber_weg', v_marke, true);
  return p_an;
end $$;

revoke all on function public.commons_inhaber_uebergeben(text, uuid, uuid, uuid) from public, anon, authenticated;
create or replace function public.commons_kassa_austritt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.commons_nachfolge('kassa', new.kassa, new.person);
  return null;
end $$;

revoke all on function public.commons_kassa_austritt() from public, anon, authenticated;

drop trigger if exists commons_kassa_austritt on public.commons_kassa_mitglieder;
create trigger commons_kassa_austritt
  after update of stand on public.commons_kassa_mitglieder
  for each row
  when (old.rolle = 'inhaber' and old.stand = 'dabei' and new.stand <> 'dabei')
  execute function public.commons_kassa_austritt();

create or replace function public.commons_projekt_austritt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.commons_nachfolge('projekt', new.projekt, new.person);
  return null;
end $$;

revoke all on function public.commons_projekt_austritt() from public, anon, authenticated;

drop trigger if exists commons_projekt_austritt on public.commons_projekt_mitglieder;
create trigger commons_projekt_austritt
  after update of stand on public.commons_projekt_mitglieder
  for each row
  when (old.rolle = 'inhaber' and old.stand = 'dabei' and new.stand <> 'dabei')
  execute function public.commons_projekt_austritt();
create or replace function public.commons_profil_weg_nachfolge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_marke text;
begin
  if to_regclass('public.commons_kassa_verlauf') is not null then
    v_marke := coalesce(current_setting('commons.kassa_weg', true), '');
    perform set_config('commons.kassa_weg', 'konto:' || old.id::text, true);
    update public.commons_kassa_verlauf
       set details = (details - 'text') || '{"text_weg": true}'::jsonb
     where von = old.id and art = 'einwand' and details ? 'text';
    perform set_config('commons.kassa_weg', v_marke, true);
  end if;
  if to_regclass('public.commons_kassa_mitglieder') is not null then
    for r in select m.kassa from public.commons_kassa_mitglieder m
              where m.person = old.id and m.rolle = 'inhaber' and m.stand = 'dabei' loop
      perform public.commons_nachfolge('kassa', r.kassa, old.id);
    end loop;
  end if;
  for r in select m.projekt from public.commons_projekt_mitglieder m
            where m.person = old.id and m.rolle = 'inhaber' and m.stand = 'dabei' loop
    perform public.commons_nachfolge('projekt', r.projekt, old.id);
  end loop;
  return old;
end $$;

revoke all on function public.commons_profil_weg_nachfolge() from public, anon, authenticated;

drop trigger if exists commons_profil_weg_nachfolge on public.commons_profiles;
create trigger commons_profil_weg_nachfolge
  before delete on public.commons_profiles
  for each row execute function public.commons_profil_weg_nachfolge();

alter table public.commons_projekte alter column inhaber drop not null;
alter table public.commons_projekte add column if not exists archiviert_am timestamptz;

do $$
declare
  v_spalte smallint;
  v_fertig boolean;
  r record;
begin
  select attnum into v_spalte from pg_attribute
   where attrelid = 'public.commons_projekte'::regclass and attname = 'inhaber' and not attisdropped;
  select count(*) = 1 and bool_and(c.conname = 'commons_projekte_inhaber_fkey' and c.confdeltype = 'n'
                                   and c.confrelid = 'public.commons_profiles'::regclass)
    into v_fertig
    from pg_constraint c
   where c.conrelid = 'public.commons_projekte'::regclass and c.contype = 'f' and c.conkey = array[v_spalte];
  if coalesce(v_fertig, false) then
    return;
  end if;
  for r in select c.conname from pg_constraint c
            where c.conrelid = 'public.commons_projekte'::regclass and c.contype = 'f' and c.conkey = array[v_spalte] loop
    execute format('alter table public.commons_projekte drop constraint %I', r.conname);
  end loop;
  alter table public.commons_projekte
    add constraint commons_projekte_inhaber_fkey
    foreign key (inhaber) references public.commons_profiles(id) on delete set null;
end
$$;

create unique index if not exists commons_projekt_ein_inhaber
  on public.commons_projekt_mitglieder (projekt) where rolle = 'inhaber' and stand = 'dabei';
alter table public.commons_projekte add column if not exists nachfolge_am timestamptz;
alter table public.commons_projekte add column if not exists nachfolge_gemeldet_am timestamptz;

create index if not exists commons_projekt_nachfolge_offen
  on public.commons_projekte (nachfolge_am) where nachfolge_gemeldet_am is null and nachfolge_am is not null;

create or replace function public.commons_aufgaben_stand(p_ich uuid, p_jetzt timestamptz, p_max integer)
returns jsonb
language sql
stable
set search_path = public
as $$
  with meine as (
    select m.projekt
      from public.commons_projekt_mitglieder m
      join public.commons_projekte p on p.id = m.projekt
     where m.person = p_ich and m.stand = 'dabei' and p.geloescht_am is null and p.archiviert_am is null
  ),
  grenze as (
    select least(greatest(coalesce(p_max, 100), 0), 500) as n
  ),
  v as (
    select z.id, z.aufgabe, z.person, z.frist, (z.stand = 'offen') as offen,
           (z.stand = 'offen' and z.frist < p_jetzt) as ueber, a.projekt, a.titel
      from public.commons_aufgaben a
      join public.commons_aufgaben_zuteilung z on z.aufgabe = a.id
     where a.von = p_ich and a.geloescht_am is null and z.person <> p_ich
       and a.projekt in (select projekt from meine)
  ),
  e as (
    select z.id, z.aufgabe, a.von, z.frist, (z.stand = 'offen') as offen,
           (z.stand = 'offen' and z.frist < p_jetzt) as ueber, a.projekt, a.titel
      from public.commons_aufgaben_zuteilung z
      join public.commons_aufgaben a on a.id = z.aufgabe
     where z.person = p_ich and a.geloescht_am is null
       and a.projekt in (select projekt from meine)
  )
  select jsonb_build_object(
    'verteilt', jsonb_build_object(
      'gesamt', (select count(*) from v),
      'offen', (select count(*) from v where offen),
      'ueberfaellig', (select count(*) from v where ueber),
      'personen', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.ueberfaellig desc, x.offen desc, x.gesamt desc, x.person)
          from (select person, count(*) as gesamt, count(*) filter (where offen) as offen,
                       count(*) filter (where ueber) as ueberfaellig
                  from v group by person
                 order by ueberfaellig desc, offen desc, gesamt desc, person
                 limit (select n from grenze)) x), '[]'::jsonb),
      'personen_zahl', (select count(distinct person) from v),
      'liste', coalesce((
        select jsonb_agg(jsonb_build_object('aufgabe', t.aufgabe, 'projekt', t.projekt, 'titel', t.titel,
                 'frist', t.frist, 'ueberfaellig', t.ueber, 'an', t.an) order by t.frist, t.aufgabe)
          from (select aufgabe, projekt, titel, min(frist) as frist, bool_or(ueber) as ueber,
                       jsonb_agg(jsonb_build_object('person', person, 'zuteilung', id, 'frist', frist, 'ueberfaellig', ueber)
                                 order by frist, person) as an
                  from v where offen
                 group by aufgabe, projekt, titel
                 order by min(frist), aufgabe
                 limit (select n from grenze)) t), '[]'::jsonb),
      'liste_zahl', (select count(distinct aufgabe) from v where offen)
    ),
    'erhalten', jsonb_build_object(
      'gesamt', (select count(*) from e),
      'offen', (select count(*) from e where offen),
      'ueberfaellig', (select count(*) from e where ueber),
      'personen', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.ueberfaellig desc, x.offen desc, x.gesamt desc, x.person)
          from (select von as person, count(*) as gesamt, count(*) filter (where offen) as offen,
                       count(*) filter (where ueber) as ueberfaellig
                  from e group by von
                 order by ueberfaellig desc, offen desc, gesamt desc, person
                 limit (select n from grenze)) x), '[]'::jsonb),
      'personen_zahl', (select count(distinct coalesce(von::text, '')) from e),
      'liste', coalesce((
        select jsonb_agg(jsonb_build_object('zuteilung', t.id, 'aufgabe', t.aufgabe, 'projekt', t.projekt, 'titel', t.titel,
                 'frist', t.frist, 'ueberfaellig', t.ueber, 'von', t.von) order by t.frist, t.id)
          from (select id, aufgabe, projekt, titel, frist, ueber, von
                  from e where offen
                 order by frist, id
                 limit (select n from grenze)) t), '[]'::jsonb),
      'liste_zahl', (select count(*) from e where offen)
    )
  )
$$;

revoke all on function public.commons_aufgaben_stand(uuid, timestamptz, integer) from public, anon, authenticated;
