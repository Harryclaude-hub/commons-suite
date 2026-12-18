

alter table public.commons_schnelllisten
  add column if not exists ich_mit boolean not null default true;
