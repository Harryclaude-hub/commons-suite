

create table if not exists public.commons_mail_sterne (
  mail uuid not null
    references public.commons_mails(id) on delete cascade,
  wer uuid not null
    references public.commons_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (mail, wer)
);

create index if not exists commons_mail_sterne_wer_idx
  on public.commons_mail_sterne (wer, created_at desc);

alter table public.commons_mail_sterne enable row level security;
revoke all on table public.commons_mail_sterne from public, anon, authenticated;
