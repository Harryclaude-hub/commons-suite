

alter table public.commons_profiles
  add column if not exists confirmed boolean not null default false;

update public.commons_profiles set confirmed = true where is_admin = true;
insert into public.commons_profiles (name, handle, code_hash, is_admin, verified, confirmed)
values ('COMMONS', 'commons', 'gesperrt', false, true, true)
on conflict (handle) do nothing;
