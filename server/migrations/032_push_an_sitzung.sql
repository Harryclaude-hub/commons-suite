

alter table public.commons_push_subs
  add column if not exists token_hash text;

create index if not exists commons_push_subs_user_token
  on public.commons_push_subs (user_id, token_hash);

