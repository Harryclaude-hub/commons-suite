

create or replace function public.commons_nur_programm_konten()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  erlaubt constant text :=
    '^(commons\.[0-9a-f]{24}|alt\.[0-9a-f]{8})@ohne-mail\.(ledger-board|immo-check)\.at$';
begin
  if tg_op = 'INSERT' then

    if new.email is null or new.email !~ erlaubt then
      raise exception 'Konten gibt es nur ueber COMMONS.' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.encrypted_password is not null
     and new.encrypted_password is distinct from old.encrypted_password then
    raise exception 'Passwoerter gibt es hier nicht mehr. Der Weg herein ist COMMONS.'
      using errcode = 'P0001';
  end if;
  if new.email is distinct from old.email and (new.email is null or new.email !~ erlaubt) then
    raise exception 'Die Adresse eines Kontos wird hier nicht geaendert.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists commons_kein_fremdes_konto on auth.users;
create trigger commons_kein_fremdes_konto
  before insert or update on auth.users
  for each row execute function public.commons_nur_programm_konten();

