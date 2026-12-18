

alter table public.commons_oeffentlich add column if not exists anordnung jsonb;

alter table public.commons_oeffentlich drop constraint if exists commons_oeffentlich_anordnung_form;
alter table public.commons_oeffentlich
  add constraint commons_oeffentlich_anordnung_form check (
    anordnung is null or (
      jsonb_typeof(anordnung) = 'object'
      and length(anordnung::text) <= 24000
      and (anordnung - 'v' - 'programm' - 'statistik') = '{}'::jsonb
      and coalesce(anordnung -> 'v' = '1'::jsonb, false)   -- fehlt v, waere der Vergleich leer (null) und der Check bestanden
      and (not (anordnung ? 'programm') or (
            jsonb_typeof(anordnung -> 'programm') = 'object'
            and ((anordnung -> 'programm') - 'handy' - 'rechner') = '{}'::jsonb))
      and (not (anordnung ? 'statistik') or (
            jsonb_typeof(anordnung -> 'statistik') = 'object'
            and ((anordnung -> 'statistik') - 'handy' - 'rechner') = '{}'::jsonb))
    )
  );
