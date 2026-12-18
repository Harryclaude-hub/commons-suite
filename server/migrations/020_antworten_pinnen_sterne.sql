

alter table public.commons_chat_messages
  add column if not exists antwort_auf uuid
    references public.commons_chat_messages(id) on delete set null,
  add column if not exists weitergeleitet boolean not null default false,
  add column if not exists angepinnt_at timestamptz,
  add column if not exists angepinnt_von uuid
    references public.commons_profiles(id) on delete set null;

create index if not exists commons_chat_angepinnt_idx
  on public.commons_chat_messages (from_user, to_user)
  where angepinnt_at is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_chat_antwort_chk') then
    alter table public.commons_chat_messages
      add constraint commons_chat_antwort_chk
      check (antwort_auf is null or antwort_auf <> id);
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commons_chat_pin_chk') then
    alter table public.commons_chat_messages
      add constraint commons_chat_pin_chk
      check (
        (angepinnt_at is null and angepinnt_von is null)
        or (angepinnt_at is not null and angepinnt_von is not null)
      );
  end if;
end $$;

create table if not exists public.commons_chat_sterne (
  nachricht uuid not null
    references public.commons_chat_messages(id) on delete cascade,
  wer uuid not null
    references public.commons_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (nachricht, wer)
);

create index if not exists commons_chat_sterne_wer_idx
  on public.commons_chat_sterne (wer, created_at desc);

alter table public.commons_chat_sterne enable row level security;
