

create table if not exists public.commons_kopplung (
  commons_user  uuid not null references public.commons_profiles(id) on delete cascade,
  program      text not null references public.commons_programs(id) on delete cascade,
  erstmals_am  timestamptz not null default now(),
  zuletzt_am   timestamptz not null default now(),
  
  quelle       text not null default 'ticket',
  primary key (commons_user, program)
);

alter table public.commons_kopplung enable row level security;

create index if not exists commons_kopplung_nach_programm
  on public.commons_kopplung (program);

insert into public.commons_kopplung (commons_user, program, erstmals_am, zuletzt_am, quelle)
select l.user_id, l.program, min(l.used_at), max(l.used_at), 'code'
from public.commons_links l
where l.used_at is not null
  and exists (select 1 from public.commons_programs p where p.id = l.program)
  and exists (select 1 from public.commons_profiles q where q.id = l.user_id)
group by l.user_id, l.program
on conflict (commons_user, program) do update
  set erstmals_am = least(public.commons_kopplung.erstmals_am, excluded.erstmals_am),
      zuletzt_am  = greatest(public.commons_kopplung.zuletzt_am, excluded.zuletzt_am);

insert into public.commons_kopplung (commons_user, program, erstmals_am, zuletzt_am, quelle)
select t.user_id, t.program, min(t.used_at), max(t.used_at), 'ticket'
from public.commons_tickets t
where t.used_at is not null and t.user_id is not null and t.program is not null
  and exists (select 1 from public.commons_programs p where p.id = t.program)
  and exists (select 1 from public.commons_profiles q where q.id = t.user_id)
group by t.user_id, t.program
on conflict (commons_user, program) do update
  set erstmals_am = least(public.commons_kopplung.erstmals_am, excluded.erstmals_am),
      zuletzt_am  = greatest(public.commons_kopplung.zuletzt_am, excluded.zuletzt_am);

