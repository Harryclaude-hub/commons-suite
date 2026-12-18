

alter table public.commons_chat_messages
  add column if not exists art text not null default 'text',
  add column if not exists anhang text,
  add column if not exists anhang_typ text,
  add column if not exists anhang_groesse integer,
  add column if not exists anhang_dauer integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'commons_chat_art_chk'
  ) then
    alter table public.commons_chat_messages
      add constraint commons_chat_art_chk
      check (art in ('text', 'foto', 'ton'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'commons_chat_inhalt_chk'
  ) then
    alter table public.commons_chat_messages
      add constraint commons_chat_inhalt_chk
      check (
        (art = 'text' and length(btrim(body)) > 0)
        or (art in ('foto', 'ton') and anhang is not null)
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'commons_chat_anhang_gross_chk'
  ) then
    alter table public.commons_chat_messages
      add constraint commons_chat_anhang_gross_chk
      check (anhang is null or length(anhang) <= 1400000);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'commons_chat_dauer_chk'
  ) then
    alter table public.commons_chat_messages
      add constraint commons_chat_dauer_chk
      check (anhang_dauer is null or (anhang_dauer >= 0 and anhang_dauer <= 7200));
  end if;
end $$;
