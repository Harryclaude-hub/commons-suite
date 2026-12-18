

create table if not exists public.commons_sticker (
  id uuid primary key default gen_random_uuid(),
  besitzer uuid not null references public.commons_profiles(id) on delete cascade,
  name text not null default '',
  typ text not null,
  groesse integer not null default 0,
  daten text not null,
  created_at timestamptz not null default now()
);

create index if not exists commons_sticker_besitzer_idx
  on public.commons_sticker (besitzer, created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_sticker_gross_chk') then
    alter table public.commons_sticker
      add constraint commons_sticker_gross_chk
      check (length(daten) <= 400000);
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_sticker_typ_chk') then
    alter table public.commons_sticker
      add constraint commons_sticker_typ_chk
      check (typ in ('image/png', 'image/webp', 'image/gif'));
  end if;
end $$;

alter table public.commons_sticker enable row level security;

alter table public.commons_chat_messages
  drop constraint if exists commons_chat_art_chk;

alter table public.commons_chat_messages
  add constraint commons_chat_art_chk
  check (art in ('text', 'foto', 'ton', 'sticker'));

alter table public.commons_chat_messages
  drop constraint if exists commons_chat_inhalt_chk;

alter table public.commons_chat_messages
  add constraint commons_chat_inhalt_chk
  check (
    (art = 'text' and length(btrim(body)) > 0)
    or (art in ('foto', 'ton', 'sticker') and anhang is not null)
  );
