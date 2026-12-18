

create table if not exists public.commons_stempel (
  id            uuid primary key default gen_random_uuid(),
  projekt       uuid not null references public.commons_projekte(id) on delete cascade,
  person        uuid not null references public.commons_profiles(id) on delete cascade,
  ein_am        timestamptz not null default now(),
  aus_am        timestamptz,
  pause_min     integer not null default 0 check (pause_min between 0 and 1440),
  notiz         text not null default '' check (char_length(notiz) <= 300),
  geaendert_von uuid references public.commons_profiles(id) on delete set null,
  geaendert_am  timestamptz,
  constraint commons_stempel_aus_nach_ein check (aus_am is null or aus_am > ein_am),
  constraint commons_stempel_hoechstens_tag check (aus_am is null or aus_am - ein_am <= interval '24 hours'),
  constraint commons_stempel_pause_passt check (aus_am is null or pause_min * interval '1 minute' < aus_am - ein_am)
);
create unique index if not exists commons_stempel_offen_einmal
  on public.commons_stempel (projekt, person) where aus_am is null;
create index if not exists commons_stempel_person_idx on public.commons_stempel (person, ein_am desc);
create index if not exists commons_stempel_projekt_idx on public.commons_stempel (projekt, ein_am desc);
create index if not exists commons_stempel_geaendert_von_idx on public.commons_stempel (geaendert_von);

create table if not exists public.commons_stempel_berichte (
  id            uuid primary key default gen_random_uuid(),
  projekt       uuid not null references public.commons_projekte(id) on delete cascade,
  person        uuid not null references public.commons_profiles(id) on delete cascade,
  tag           date not null,
  text          text not null default '' check (char_length(text) <= 4000),
  transkript    text not null default '' check (char_length(transkript) <= 8000),
  audio_typ     text check (audio_typ is null or audio_typ ~ '^audio/(webm|mp4|ogg|mpeg|aac)(;codecs=[a-z0-9.]+)?$'),
  audio         text check (audio is null or (char_length(audio) <= 1400000 and audio ~ '^[A-Za-z0-9+/]+={0,2}$')),
  audio_dauer   integer check (audio_dauer is null or audio_dauer between 0 and 900),
  erstellt_am   timestamptz not null default now(),
  geaendert_am  timestamptz not null default now(),
  constraint commons_stempel_berichte_audio_ganz check ((audio is null) = (audio_typ is null)),
  constraint commons_stempel_berichte_einmal unique (projekt, person, tag)
);
create index if not exists commons_stempel_berichte_person_idx on public.commons_stempel_berichte (person, tag desc);
create index if not exists commons_stempel_berichte_projekt_idx on public.commons_stempel_berichte (projekt, tag desc);

alter table public.commons_stempel enable row level security;
alter table public.commons_stempel_berichte enable row level security;
revoke all on table public.commons_stempel from public, anon, authenticated;
revoke all on table public.commons_stempel_berichte from public, anon, authenticated;
