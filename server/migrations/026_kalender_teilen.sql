

create table if not exists public.commons_kalender_teilen (
  a               uuid not null references public.commons_profiles(id) on delete cascade,
  b               uuid not null references public.commons_profiles(id) on delete cascade,

  
  angefragt_von   uuid not null references public.commons_profiles(id) on delete cascade,

  stand           text not null default 'angefragt',
  angefragt_am    timestamptz not null default now(),
  beantwortet_am  timestamptz,

  primary key (a, b),
  constraint commons_teilen_reihenfolge check (a < b),
  constraint commons_teilen_stand_wahl  check (stand in ('angefragt', 'aktiv', 'abgelehnt'))
);

alter table public.commons_kalender_teilen enable row level security;

create index if not exists commons_teilen_nach_b on public.commons_kalender_teilen (b);

alter table public.commons_termine
  add column if not exists sichtbar text not null default 'privat';

alter table public.commons_termine
  drop constraint if exists commons_termine_sichtbar_wahl;
alter table public.commons_termine
  add constraint commons_termine_sichtbar_wahl check (sichtbar in ('privat', 'geteilt'));

alter table public.commons_termine
  add column if not exists erstellt_von uuid references public.commons_profiles(id) on delete set null;

update public.commons_termine set erstellt_von = commons_user where erstellt_von is null;

alter table public.commons_termine
  add column if not exists wdh     text not null default 'nie',
  add column if not exists wdh_bis date;

alter table public.commons_termine
  drop constraint if exists commons_termine_wdh_wahl;
alter table public.commons_termine
  add constraint commons_termine_wdh_wahl
  check (wdh in ('nie', 'taeglich', 'woechentlich', 'zweiwoechentlich', 'monatlich', 'jaehrlich'));

alter table public.commons_termine
  drop constraint if exists commons_termine_wdh_ende;
alter table public.commons_termine
  add constraint commons_termine_wdh_ende check (wdh_bis is null or wdh_bis >= tag);

alter table public.commons_termine
  drop constraint if exists commons_termine_wdh_stimmig;
alter table public.commons_termine
  add constraint commons_termine_wdh_stimmig check (wdh <> 'nie' or wdh_bis is null);

create table if not exists public.commons_termin_ausnahme (
  termin      uuid not null references public.commons_termine(id) on delete cascade,
  tag         date not null,
  erledigt    boolean not null default false,
  abgesagt    boolean not null default false,
  gesetzt_am  timestamptz not null default now(),
  primary key (termin, tag)
);

alter table public.commons_termin_ausnahme enable row level security;

