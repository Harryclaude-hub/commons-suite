

create table if not exists public.commons_stempel_plan (
  projekt       uuid not null references public.commons_projekte(id) on delete cascade,
  person        uuid not null references public.commons_profiles(id) on delete cascade,
  an            boolean not null default true,
  tage          jsonb not null default '{}'::jsonb check (jsonb_typeof(tage) = 'object' and char_length(tage::text) <= 600),
  erinnert_ein  date,
  erinnert_aus  date,
  geaendert_am  timestamptz not null default now(),
  primary key (projekt, person)
);
create index if not exists commons_stempel_plan_person_idx on public.commons_stempel_plan (person);

alter table public.commons_schnell_punkte add column if not exists wiederholung smallint;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_schnell_punkte_wiederholung_ok' and conrelid = 'public.commons_schnell_punkte'::regclass) then
    alter table public.commons_schnell_punkte add constraint commons_schnell_punkte_wiederholung_ok
      check (wiederholung is null or (wiederholung in (1, 2, 7) and faellig is not null));
  end if;
end $$;
create index if not exists commons_schnell_punkte_wiederholt_idx on public.commons_schnell_punkte (faellig) where wiederholung is not null;

alter table public.commons_stempel_plan enable row level security;
revoke all on table public.commons_stempel_plan from public, anon, authenticated;
revoke all on table public.commons_schnell_punkte from public, anon, authenticated;
