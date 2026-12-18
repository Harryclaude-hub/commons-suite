

do $$
declare
  r record;
  sr oid;
begin
  select oid into sr from pg_roles where rolname = 'service_role';

  for r in
    select c.relname, c.relowner, c.relacl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname like 'commons\_%'
      and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
    order by c.relname
  loop
    if sr is null or not exists (
      select 1
      from aclexplode(coalesce(r.relacl, acldefault('r', r.relowner))) a
      where a.grantee = sr and a.privilege_type = 'SELECT'
    ) then
      raise warning 'commons: public.% bleibt unangetastet, service_role hat dort kein eigenes SELECT. Bitte von Hand pruefen.',
        r.relname;
      continue;
    end if;

    execute format('revoke all on public.%I from anon, authenticated', r.relname);
  end loop;
end
$$;

do $$
declare
  f record;
  sr oid;
begin
  select oid into sr from pg_roles where rolname = 'service_role';

  for f in
    select p.oid, p.proname, p.proowner, p.proacl,
           pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'commons\_%'
      and p.prokind = 'f'
    order by p.proname
  loop
    if sr is null or not exists (
      select 1
      from aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
      where a.grantee = sr and a.privilege_type = 'EXECUTE'
    ) then
      raise warning 'commons: public.%(%) bleibt unangetastet, service_role hat dort kein eigenes EXECUTE. Bitte von Hand pruefen.',
        f.proname, f.args;
      continue;
    end if;

    execute format('revoke execute on function public.%I(%s) from public, anon, authenticated',
                   f.proname, f.args);
  end loop;
end
$$;

do $$
begin
  if to_regprocedure('public.commons_termine_geaendert()') is not null then
    execute 'alter function public.commons_termine_geaendert() set search_path = public';
  end if;
  if to_regprocedure('public.commons_wallet_tresor_geaendert()') is not null then
    execute 'alter function public.commons_wallet_tresor_geaendert() set search_path = public';
  end if;
end
$$;

update public.commons_calls
   set secret = ''
 where secret <> ''
   and (status not in ('ringing', 'accepted')
        or created_at < now() - interval '1 day');

select 'tabelle' as art, c.relname::text as objekt, r.rolname::text as rolle
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_roles r on r.rolname in ('anon', 'authenticated')
where n.nspname = 'public'
  and c.relname like 'commons\_%'
  and c.relkind in ('r', 'v', 'm', 'p', 'f')
  and has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
union all
select 'sequenz', c.relname::text, r.rolname::text
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
join pg_roles r on r.rolname in ('anon', 'authenticated')
where n.nspname = 'public'
  and c.relname like 'commons\_%'
  and c.relkind = 'S'
  and has_sequence_privilege(r.oid, c.oid, 'USAGE, SELECT, UPDATE')
union all
select 'funktion', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', r.rolname::text
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join pg_roles r on r.rolname in ('anon', 'authenticated')
where n.nspname = 'public'
  and p.proname like 'commons\_%'
  and p.prokind = 'f'
  and has_function_privilege(r.oid, p.oid, 'EXECUTE')
order by 1, 2, 3;
