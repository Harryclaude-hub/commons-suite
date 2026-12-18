

alter table public.commons_chat_messages
  add column if not exists delivered_at timestamptz;

create index if not exists commons_chat_unzugestellt_idx
  on public.commons_chat_messages (to_user)
  where delivered_at is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_chat_zeiten_chk') then
    alter table public.commons_chat_messages
      add constraint commons_chat_zeiten_chk
      check (
        (delivered_at is null or delivered_at >= created_at)
        and (read_at is null or read_at >= created_at)
      );
  end if;
end $$;

create table if not exists public.commons_chat_reaktionen (
  nachricht uuid not null
    references public.commons_chat_messages(id) on delete cascade,
  wer uuid not null
    references public.commons_profiles(id) on delete cascade,
  zeichen text not null,
  created_at timestamptz not null default now(),
  primary key (nachricht, wer)
);

create index if not exists commons_chat_reaktionen_nachricht_idx
  on public.commons_chat_reaktionen (nachricht);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_reaktion_zeichen_chk') then
    alter table public.commons_chat_reaktionen
      add constraint commons_reaktion_zeichen_chk
      check (length(zeichen) between 1 and 8);
  end if;
end $$;

alter table public.commons_chat_reaktionen enable row level security;

create table if not exists public.commons_mail_anhaenge (
  id uuid primary key default gen_random_uuid(),
  mail uuid not null references public.commons_mails(id) on delete cascade,
  art text not null,
  name text not null default '',
  typ text not null,
  groesse integer not null default 0,
  dauer integer,
  daten text not null,
  created_at timestamptz not null default now()
);

create index if not exists commons_mail_anhaenge_mail_idx
  on public.commons_mail_anhaenge (mail);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_mail_anhang_art_chk') then
    alter table public.commons_mail_anhaenge
      add constraint commons_mail_anhang_art_chk
      check (art in ('foto', 'ton', 'datei'));
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_mail_anhang_gross_chk') then
    alter table public.commons_mail_anhaenge
      add constraint commons_mail_anhang_gross_chk
      check (length(daten) <= 1400000);
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_mail_anhang_dauer_chk') then
    alter table public.commons_mail_anhaenge
      add constraint commons_mail_anhang_dauer_chk
      check (dauer is null or (dauer >= 0 and dauer <= 7200));
  end if;
end $$;

alter table public.commons_mail_anhaenge enable row level security;
