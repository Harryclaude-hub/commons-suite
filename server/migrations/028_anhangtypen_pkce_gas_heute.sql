

alter table public.commons_mail_anhaenge
  drop constraint if exists commons_mail_anhang_typ_chk;
alter table public.commons_mail_anhaenge
  add constraint commons_mail_anhang_typ_chk
  check (typ ~ '^[a-z0-9][a-z0-9!#$&^_.+-]{0,62}/[a-z0-9][a-z0-9!#$&^_.+-]{0,98}$')
  not valid;
alter table public.commons_chat_messages
  drop constraint if exists commons_chat_anhang_typ_chk;
alter table public.commons_chat_messages
  add constraint commons_chat_anhang_typ_chk
  check (anhang_typ is null
         or anhang_typ ~ '^[a-z0-9][a-z0-9!#$&^_.+-]{0,62}/[a-z0-9][a-z0-9!#$&^_.+-]{0,98}$')
  not valid;

alter table public.commons_client_codes
  add column if not exists code_challenge text,
  add column if not exists code_challenge_art text;

alter table public.commons_client_codes
  drop constraint if exists commons_client_codes_challenge_chk;
alter table public.commons_client_codes
  add constraint commons_client_codes_challenge_chk
  check (
    (code_challenge is null and code_challenge_art is null)
    or (code_challenge ~ '^[A-Za-z0-9_-]{43}$' and code_challenge_art = 'S256')
  );
drop view if exists public.commons_gas_heute;
