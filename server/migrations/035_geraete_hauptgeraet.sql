

alter table public.commons_device_tokens add column if not exists geraet text;
alter table public.commons_device_tokens drop constraint if exists commons_device_tokens_geraet_form;
alter table public.commons_device_tokens
  add constraint commons_device_tokens_geraet_form check (geraet is null or geraet ~ '^[a-f0-9]{32}$');

alter table public.commons_device_tokens add column if not exists haupt boolean not null default false;
alter table public.commons_device_tokens add column if not exists haupt_seit timestamptz;

create index if not exists commons_device_tokens_konto_geraet
  on public.commons_device_tokens (user_id, geraet);

create unique index if not exists commons_device_tokens_ein_haupt
  on public.commons_device_tokens (user_id) where haupt;

