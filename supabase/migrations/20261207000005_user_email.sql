-- Optional email on people. Same hierarchy rules as the other user functions.

-- create_profile gains an optional email (old 3-argument call still works via the default).
drop function public.create_profile(text, text, text);

create function public.create_profile(
  p_name text, p_phone text, p_role text, p_email text default null
) returns public.users
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  rec public.users;
  clean_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  if not public.internal_can_manage(u.role, p_role) then
    raise exception '% cannot create a % account', u.role, p_role using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\+233[0-9]{9}$' then
    raise exception 'Phone must be a Ghana number in +233XXXXXXXXX format';
  end if;
  if p_name is null or length(btrim(p_name)) = 0 then
    raise exception 'Name is required';
  end if;
  if clean_email is not null and clean_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'That email address does not look valid';
  end if;

  begin
    insert into public.users (name, phone, role, created_by, email)
    values (btrim(p_name), p_phone, p_role, u.id, clean_email)
    returning * into rec;
  exception when unique_violation then
    raise exception 'That phone number or email is already registered';
  end;

  perform public.internal_audit(u.id, 'user.create', 'users', rec.id, null, to_jsonb(rec));
  return rec;
end
$$;

create function public.set_user_email(p_user_id uuid, p_email text) returns public.users
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  target public.users;
  rec public.users;
  clean_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  select * into target from public.users where id = p_user_id for update;
  if not found or not public.internal_can_manage(u.role, target.role) then
    raise exception 'User not found or not allowed' using errcode = '42501';
  end if;
  if clean_email is not null and clean_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'That email address does not look valid';
  end if;

  begin
    update public.users set email = clean_email where id = target.id returning * into rec;
  exception when unique_violation then
    raise exception 'That email is already used by someone else';
  end;

  perform public.internal_audit(u.id, 'user.set_email', 'users', rec.id, to_jsonb(target), to_jsonb(rec));
  return rec;
end
$$;

revoke all on function public.create_profile(text, text, text, text) from public, anon;
grant execute on function public.create_profile(text, text, text, text) to authenticated, service_role;

revoke all on function public.set_user_email(uuid, text) from public, anon;
grant execute on function public.set_user_email(uuid, text) to authenticated, service_role;
