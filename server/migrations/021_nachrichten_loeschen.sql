

alter table public.commons_chat_messages
  add column if not exists del_sender boolean not null default false,
  add column if not exists del_recipient boolean not null default false,
  add column if not exists geloescht_at timestamptz,
  add column if not exists geloescht_von uuid
    references public.commons_profiles(id) on delete set null;

alter table public.commons_chat_messages
  drop constraint if exists commons_chat_art_chk;

alter table public.commons_chat_messages
  add constraint commons_chat_art_chk
  check (art in ('text', 'foto', 'ton', 'sticker', 'geloescht'));

alter table public.commons_chat_messages
  drop constraint if exists commons_chat_inhalt_chk;

alter table public.commons_chat_messages
  add constraint commons_chat_inhalt_chk
  check (
    (art = 'text' and length(btrim(body)) > 0)
    or (art in ('foto', 'ton', 'sticker') and anhang is not null)

    or (art = 'geloescht' and anhang is null and length(btrim(body)) = 0)
  );

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_chat_geloescht_chk') then
    alter table public.commons_chat_messages
      add constraint commons_chat_geloescht_chk
      check (
        (geloescht_at is null and geloescht_von is null)
        or (geloescht_at is not null and geloescht_von is not null)
      );
  end if;
end $$;
