

create table if not exists public.commons_kassa_gesamt_zuschauer (

  eigentuemer  uuid not null references public.commons_profiles(id) on delete cascade,

  person       uuid not null references public.commons_profiles(id) on delete cascade,
  stand        text not null default 'eingeladen',
  eingeladen_am timestamptz not null default now(),
  antwort_am   timestamptz,
  primary key (eigentuemer, person)
);
alter table public.commons_kassa_gesamt_zuschauer drop constraint if exists commons_kassa_gesamt_zuschauer_form;
alter table public.commons_kassa_gesamt_zuschauer
  add constraint commons_kassa_gesamt_zuschauer_form check (
    stand in ('eingeladen', 'dabei')
    and eigentuemer <> person
    and (stand = 'eingeladen' or antwort_am is not null)
  );
create index if not exists commons_kassa_gesamt_zuschauer_person on public.commons_kassa_gesamt_zuschauer (person);

alter table public.commons_kassa_gesamt_zuschauer enable row level security;
revoke all on table public.commons_kassa_gesamt_zuschauer from public, anon, authenticated;

create or replace function public.commons_kassa_gesamt_regeln()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.commons_kassa_gesamt_zuschauer z where z.eigentuemer = new.eigentuemer) >= 30 then
    perform public.commons_kassa_halt('commons_gesamt_voll',
      'Eine Uebersicht teilt man hoechstens mit 30 Personen.', 'Eine Einladung zurueckziehen.');
  end if;
  return new;
end $$;
revoke all on function public.commons_kassa_gesamt_regeln() from public, anon, authenticated;

drop trigger if exists commons_kassa_gesamt_regeln on public.commons_kassa_gesamt_zuschauer;
create trigger commons_kassa_gesamt_regeln
  before insert on public.commons_kassa_gesamt_zuschauer
  for each row execute function public.commons_kassa_gesamt_regeln();
