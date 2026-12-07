-- Who may close a shift:
--   STAFF can close only the shift they opened.
--   MANAGER, ADMIN and SYSADMIN can close any open shift on behalf of the person who opened it.
-- Everyone's close is audited with their own id. Managers and owners also sign off afterwards (review_shift).

create or replace function public.close_shift(
  p_shift_id uuid, p_counts jsonb, p_cash numeric, p_momo numeric, p_notes text default null
) returns public.shifts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  s public.shifts;
  over_names text;
  total_expected numeric(10, 2);
  new_variance numeric(10, 2);
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF']);

  select * into s from public.shifts where id = p_shift_id for update;
  if not found then
    raise exception 'Shift not found';
  end if;
  if s.status <> 'OPEN' then
    raise exception 'This shift is already closed';
  end if;
  if u.role = 'STAFF' and s.staff_id <> u.id then
    raise exception 'Staff can only close the shift they opened' using errcode = '42501';
  end if;
  if p_cash is null or p_cash < 0 or p_momo is null or p_momo < 0 then
    raise exception 'Cash and MoMo/card amounts cannot be negative';
  end if;
  if p_counts is null or jsonb_typeof(p_counts) <> 'array' then
    raise exception 'Closing counts are required';
  end if;

  create temporary table pg_temp.counts on commit drop as
    select c.item_id, c.closing_qty
    from jsonb_to_recordset(p_counts) as c (item_id uuid, closing_qty numeric);

  if exists (select 1 from pg_temp.counts where item_id is null or closing_qty is null or closing_qty < 0) then
    raise exception 'Every count needs an item and a quantity of zero or more';
  end if;
  if exists (select 1 from pg_temp.counts group by item_id having count(*) > 1) then
    raise exception 'Duplicate item in counts';
  end if;
  if exists (select 1 from pg_temp.counts c
             where not exists (select 1 from public.shift_items si
                               where si.shift_id = s.id and si.item_id = c.item_id)) then
    raise exception 'Counts include an item that is not part of this shift';
  end if;
  if exists (select 1 from public.shift_items si
             where si.shift_id = s.id
               and not exists (select 1 from pg_temp.counts c where c.item_id = si.item_id)) then
    raise exception 'Count every item (enter 0 if none left)';
  end if;

  -- Stock that came from the store during this shift.
  update public.shift_items si
  set added_qty = coalesce((
    select sum(t.quantity) from public.stock_transfers t
    where t.item_id = si.item_id and t.destination = 'BAR' and t.created_at >= s.opened_at), 0)
  where si.shift_id = s.id;

  select string_agg(i.name, ', ') into over_names
  from public.shift_items si
  join pg_temp.counts c on c.item_id = si.item_id
  join public.items i on i.id = si.item_id
  where si.shift_id = s.id and c.closing_qty > si.opening_qty + si.added_qty;
  if over_names is not null then
    raise exception 'Closing count is higher than the stock available for: %. Recount, or ask a manager to record the missing transfer/adjustment.', over_names;
  end if;

  update public.shift_items si
  set closing_qty = c.closing_qty,
      sold_qty = si.opening_qty + si.added_qty - c.closing_qty,
      expected_amount = round((si.opening_qty + si.added_qty - c.closing_qty) * si.selling_price_snapshot, 2)
  from pg_temp.counts c
  where si.shift_id = s.id and c.item_id = si.item_id;

  -- The physical count becomes the new bar stock.
  update public.items i
  set bar_qty = si.closing_qty, updated_at = now()
  from public.shift_items si
  where si.shift_id = s.id and si.item_id = i.id;

  select coalesce(sum(expected_amount), 0) into total_expected
  from public.shift_items where shift_id = s.id;
  new_variance := round(p_cash + p_momo - total_expected, 2);

  update public.shifts set
    status = case when new_variance < 0 then 'FLAGGED' else 'CLOSED' end,
    closed_at = now(),
    expected_revenue = total_expected,
    actual_cash = p_cash,
    actual_momo_card = p_momo,
    variance = new_variance,
    notes = nullif(btrim(p_notes), '')
  where id = s.id returning * into s;

  perform public.internal_audit(u.id, 'shift.close', 'shifts', s.id, null, to_jsonb(s));
  return s;
end
$$;
