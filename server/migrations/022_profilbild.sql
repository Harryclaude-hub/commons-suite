

alter table public.commons_profiles
  add column if not exists bild text,
  add column if not exists bild_typ text,
  add column if not exists bild_stand timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_profil_bild_gross_chk') then
    alter table public.commons_profiles
      add constraint commons_profil_bild_gross_chk
      check (bild is null or length(bild) <= 60000);
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_profil_bild_typ_chk') then
    alter table public.commons_profiles
      add constraint commons_profil_bild_typ_chk
      check (bild_typ is null or bild_typ in ('image/webp', 'image/png'));
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_profil_bild_ganz_chk') then
    alter table public.commons_profiles
      add constraint commons_profil_bild_ganz_chk
      check (
        (bild is null and bild_typ is null and bild_stand is null)
        or (bild is not null and bild_typ is not null and bild_stand is not null)
      );
  end if;
end $$;
