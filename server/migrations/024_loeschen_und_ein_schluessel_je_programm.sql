

alter table public.commons_mails
  drop constraint if exists commons_mails_to_user_fkey;
alter table public.commons_mails
  drop constraint if exists commons_mails_to_user_fkey;
alter table public.commons_mails
  add constraint commons_mails_to_user_fkey
  foreign key (to_user) references public.commons_profiles(id) on delete cascade;

create unique index if not exists commons_programs_ein_schluessel
  on public.commons_programs (aus_client)
  where aus_client is not null;

