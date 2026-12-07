-- Only a MANAGER signs off closed shifts. Owners (ADMIN) and SYSADMIN can view them but not sign them off.

create or replace function public.review_shift(p_shift_id uuid, p_note text default null) returns public.shifts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  s public.shifts;
begin
  u := public.internal_require_role(array['MANAGER']);

  select * into s from public.shifts where id = p_shift_id for update;
  if not found then
    raise exception 'Shift not found';
  end if;
  if s.status = 'OPEN' then
    raise exception 'The shift is still open';
  end if;
  if s.reviewed_at is not null then
    raise exception 'This shift is already signed off';
  end if;
  if s.staff_id = u.id then
    raise exception 'You cannot sign off your own shift' using errcode = '42501';
  end if;
  if s.status = 'FLAGGED' and (p_note is null or length(btrim(p_note)) < 5) then
    raise exception 'A note is required to sign off a flagged shift';
  end if;

  update public.shifts
  set reviewed_by = u.id, reviewed_at = now(), review_note = nullif(btrim(p_note), '')
  where id = s.id returning * into s;

  perform public.internal_audit(u.id, 'shift.review', 'shifts', s.id, null, to_jsonb(s));
  return s;
end
$$;
