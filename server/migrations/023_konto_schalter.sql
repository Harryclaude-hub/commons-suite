

alter table public.commons_profiles
  add column if not exists wallet_frei boolean not null default false;

update public.commons_profiles p set wallet_frei = true
where exists (select 1 from public.commons_wallet_tresor t where t.commons_user = p.id);

update public.commons_profiles set wallet_frei = true where is_admin;

alter table public.commons_profiles
  add column if not exists entwickler boolean not null default false;

alter table public.commons_profiles
  add column if not exists key_limit integer not null default 0;

alter table public.commons_profiles
  drop constraint if exists commons_key_limit_bereich;
alter table public.commons_profiles
  add constraint commons_key_limit_bereich check (key_limit >= 0 and key_limit <= 100);

update public.commons_profiles p set
  entwickler = true,
  key_limit = greatest(3, (select count(*) from public.commons_clients c where c.besitzer = p.id))
where exists (select 1 from public.commons_clients c where c.besitzer = p.id);

update public.commons_profiles set entwickler = true, key_limit = 100 where is_admin;

alter table public.commons_profiles
  add column if not exists wallet_frei_am  timestamptz,
  add column if not exists entwickler_am   timestamptz;

update public.commons_profiles set wallet_frei_am = now() where wallet_frei and wallet_frei_am is null;
update public.commons_profiles set entwickler_am  = now() where entwickler  and entwickler_am  is null;

