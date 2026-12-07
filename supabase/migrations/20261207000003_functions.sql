-- All writes go through these functions. Each one:
--   1. resolves the caller from the JWT and rejects inactive / wrong-role callers,
--   2. validates input,
--   3. changes stock + ledger rows in a single transaction,
--   4. writes an audit_log row.

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------
create function public.internal_require_role(allowed text[]) returns public.users
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u public.users;
begin
  select * into u from public.users where auth_user_id = auth.uid() and is_active;
  if not found then
    raise exception 'Not signed in or account deactivated' using errcode = '28000';
  end if;
  if not (u.role = any (allowed)) then
    raise exception 'Your role (%) is not allowed to do this', u.role using errcode = '42501';
  end if;
  return u;
end
$$;

create function public.internal_audit(
  p_actor uuid, p_action text, p_entity text, p_entity_id uuid, p_before jsonb, p_after jsonb
) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, before_data, after_data)
  values (p_actor, p_action, p_entity, p_entity_id, p_before, p_after)
$$;

create function public.internal_can_manage(p_caller_role text, p_target_role text) returns boolean
language sql immutable as $$
  select case p_caller_role
    when 'SYSADMIN' then p_target_role in ('ADMIN', 'MANAGER', 'STAFF')
    when 'ADMIN' then p_target_role in ('MANAGER', 'STAFF')
    when 'MANAGER' then p_target_role = 'STAFF'
    else false
  end
$$;

revoke all on function public.internal_require_role(text[]) from public, anon, authenticated;
revoke all on function public.internal_audit(uuid, text, text, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.internal_can_manage(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create function public.create_profile(p_name text, p_phone text, p_role text) returns public.users
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  rec public.users;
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

  begin
    insert into public.users (name, phone, role, created_by)
    values (btrim(p_name), p_phone, p_role, u.id)
    returning * into rec;
  exception when unique_violation then
    raise exception 'That phone number is already registered';
  end;

  perform public.internal_audit(u.id, 'user.create', 'users', rec.id, null, to_jsonb(rec));
  return rec;
end
$$;

create function public.update_profile(p_user_id uuid, p_name text, p_role text) returns public.users
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  target public.users;
  rec public.users;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  select * into target from public.users where id = p_user_id for update;
  if not found or not public.internal_can_manage(u.role, target.role) then
    raise exception 'User not found or not allowed' using errcode = '42501';
  end if;
  if not public.internal_can_manage(u.role, p_role) then
    raise exception '% cannot assign the % role', u.role, p_role using errcode = '42501';
  end if;
  if p_name is null or length(btrim(p_name)) = 0 then
    raise exception 'Name is required';
  end if;

  update public.users set name = btrim(p_name), role = p_role
  where id = target.id returning * into rec;

  perform public.internal_audit(u.id, 'user.update', 'users', rec.id, to_jsonb(target), to_jsonb(rec));
  return rec;
end
$$;

create function public.set_user_active(p_user_id uuid, p_active boolean) returns public.users
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  target public.users;
  rec public.users;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  select * into target from public.users where id = p_user_id for update;
  if not found or not public.internal_can_manage(u.role, target.role) then
    raise exception 'User not found or not allowed' using errcode = '42501';
  end if;
  if target.id = u.id then
    raise exception 'You cannot change your own active status';
  end if;

  update public.users set is_active = p_active where id = target.id returning * into rec;

  perform public.internal_audit(
    u.id, case when p_active then 'user.activate' else 'user.deactivate' end,
    'users', rec.id, to_jsonb(target), to_jsonb(rec));
  return rec;
end
$$;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create function public.upsert_item(
  p_id uuid, p_name text, p_category text, p_unit text,
  p_cost_price numeric, p_selling_price numeric, p_reorder_level integer, p_is_active boolean
) returns public.items
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  before_row public.items;
  rec public.items;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN']);
  if p_name is null or length(btrim(p_name)) = 0 or p_unit is null or length(btrim(p_unit)) = 0 then
    raise exception 'Name and unit are required';
  end if;
  if p_category = 'BAR_DRINK' and p_selling_price is null then
    raise exception 'Bar items need a selling price';
  end if;
  if p_cost_price is null or p_cost_price < 0 or (p_selling_price is not null and p_selling_price < 0) then
    raise exception 'Prices cannot be negative';
  end if;

  begin
    if p_id is null then
      insert into public.items (name, category, unit, cost_price, selling_price, reorder_level, is_active)
      values (btrim(p_name), p_category, btrim(p_unit), p_cost_price, p_selling_price,
              coalesce(p_reorder_level, 5), coalesce(p_is_active, true))
      returning * into rec;
      perform public.internal_audit(u.id, 'item.create', 'items', rec.id, null, to_jsonb(rec));
    else
      select * into before_row from public.items where id = p_id for update;
      if not found then
        raise exception 'Item not found';
      end if;
      update public.items set
        name = btrim(p_name), category = p_category, unit = btrim(p_unit),
        cost_price = p_cost_price, selling_price = p_selling_price,
        reorder_level = coalesce(p_reorder_level, reorder_level),
        is_active = coalesce(p_is_active, is_active), updated_at = now()
      where id = p_id returning * into rec;
      perform public.internal_audit(u.id, 'item.update', 'items', rec.id, to_jsonb(before_row), to_jsonb(rec));
    end if;
  exception when unique_violation then
    raise exception 'An item with that name and unit already exists';
  end;

  return rec;
end
$$;

-- ---------------------------------------------------------------------------
-- Stock-in
-- ---------------------------------------------------------------------------
create function public.record_purchase(
  p_item_id uuid, p_quantity numeric, p_unit_cost numeric,
  p_supplier text default null, p_receipt_url text default null
) returns public.stock_purchases
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  it public.items;
  rec public.stock_purchases;
  on_hand numeric;
  new_cost numeric(10, 2);
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;
  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Unit cost cannot be negative';
  end if;

  select * into it from public.items where id = p_item_id and is_active for update;
  if not found then
    raise exception 'Item not found or inactive';
  end if;

  -- Weighted-average cost across everything on hand (store + bar).
  on_hand := it.store_qty + it.bar_qty;
  new_cost := case
    when on_hand <= 0 then p_unit_cost
    else round((on_hand * it.cost_price + p_quantity * p_unit_cost) / (on_hand + p_quantity), 2)
  end;

  update public.items
  set store_qty = store_qty + p_quantity, cost_price = new_cost, updated_at = now()
  where id = it.id;

  insert into public.stock_purchases
    (item_id, quantity, unit_cost, total_cost, supplier, receipt_url, recorded_by)
  values
    (it.id, p_quantity, p_unit_cost, round(p_quantity * p_unit_cost, 2),
     nullif(btrim(p_supplier), ''), nullif(btrim(p_receipt_url), ''), u.id)
  returning * into rec;

  perform public.internal_audit(u.id, 'stock.purchase', 'stock_purchases', rec.id,
    jsonb_build_object('store_qty', it.store_qty, 'cost_price', it.cost_price), to_jsonb(rec));
  return rec;
end
$$;

-- ---------------------------------------------------------------------------
-- Store -> Bar / Kitchen
-- ---------------------------------------------------------------------------
create function public.transfer_stock(
  p_item_id uuid, p_destination text, p_quantity numeric, p_received_by_name text default null
) returns public.stock_transfers
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  it public.items;
  rec public.stock_transfers;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  if p_destination not in ('BAR', 'KITCHEN') then
    raise exception 'Destination must be BAR or KITCHEN';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;

  select * into it from public.items where id = p_item_id and is_active for update;
  if not found then
    raise exception 'Item not found or inactive';
  end if;
  if p_quantity > it.store_qty then
    raise exception 'Only % % in the store for %', it.store_qty, it.unit, it.name;
  end if;
  if p_destination = 'BAR' and it.selling_price is null then
    raise exception '% has no selling price, so it cannot go to the bar', it.name;
  end if;

  update public.items
  set store_qty = store_qty - p_quantity,
      bar_qty = bar_qty + case when p_destination = 'BAR' then p_quantity else 0 end,
      updated_at = now()
  where id = it.id;

  insert into public.stock_transfers
    (item_id, destination, quantity, unit_cost_snapshot, issued_by, received_by_name)
  values
    (it.id, p_destination, p_quantity, it.cost_price, u.id, nullif(btrim(p_received_by_name), ''))
  returning * into rec;

  perform public.internal_audit(u.id, 'stock.transfer', 'stock_transfers', rec.id, null, to_jsonb(rec));
  return rec;
end
$$;

-- ---------------------------------------------------------------------------
-- Manual correction (mandatory reason)
-- ---------------------------------------------------------------------------
create function public.adjust_stock(
  p_item_id uuid, p_location text, p_delta numeric, p_reason text
) returns public.stock_adjustments
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  it public.items;
  rec public.stock_adjustments;
  qty_before numeric(10, 2);
  qty_after numeric(10, 2);
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);
  if p_location not in ('STORE', 'BAR') then
    raise exception 'Location must be STORE or BAR';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'Adjustment cannot be zero';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 5 then
    raise exception 'A reason (at least 5 characters) is required';
  end if;

  if p_location = 'BAR' and exists (select 1 from public.shifts where status = 'OPEN') then
    raise exception 'Bar stock cannot be adjusted while a shift is open. Close the shift first.';
  end if;

  select * into it from public.items where id = p_item_id for update;
  if not found then
    raise exception 'Item not found';
  end if;

  qty_before := case when p_location = 'STORE' then it.store_qty else it.bar_qty end;
  qty_after := qty_before + p_delta;
  if qty_after < 0 then
    raise exception 'Adjustment would make % stock negative (now %)', lower(p_location), qty_before;
  end if;

  update public.items set
    store_qty = case when p_location = 'STORE' then qty_after else store_qty end,
    bar_qty = case when p_location = 'BAR' then qty_after else bar_qty end,
    updated_at = now()
  where id = it.id;

  insert into public.stock_adjustments
    (item_id, location, delta, qty_before, qty_after, reason, adjusted_by)
  values (it.id, p_location, p_delta, qty_before, qty_after, btrim(p_reason), u.id)
  returning * into rec;

  perform public.internal_audit(u.id, 'stock.adjust', 'stock_adjustments', rec.id, null, to_jsonb(rec));
  return rec;
end
$$;

-- ---------------------------------------------------------------------------
-- Shifts
-- ---------------------------------------------------------------------------
create function public.open_shift() returns public.shifts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  rec public.shifts;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF']);

  begin
    insert into public.shifts (staff_id) values (u.id) returning * into rec;
  exception when unique_violation then
    raise exception 'A shift is already open. It must be closed before a new one starts.';
  end;

  insert into public.shift_items (shift_id, item_id, opening_qty, selling_price_snapshot)
  select rec.id, i.id, i.bar_qty, i.selling_price
  from public.items i
  where i.is_active and i.selling_price is not null;

  perform public.internal_audit(u.id, 'shift.open', 'shifts', rec.id, null, to_jsonb(rec));
  return rec;
end
$$;

-- p_counts: [{ "item_id": "<uuid>", "closing_qty": 12 }, ...] covering EVERY item of the shift.
create function public.close_shift(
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
    raise exception 'This shift belongs to someone else' using errcode = '42501';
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

create function public.review_shift(p_shift_id uuid, p_note text default null) returns public.shifts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  s public.shifts;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER']);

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

-- ---------------------------------------------------------------------------
-- Shift reads (STAFF go through these so they never see expected stock while counting)
-- ---------------------------------------------------------------------------
create function public.get_open_shift() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  s public.shifts;
  staff_name text;
  mine boolean;
  show_stock boolean;
  items_json jsonb;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF']);
  select * into s from public.shifts where status = 'OPEN';
  if not found then
    return null;
  end if;

  select name into staff_name from public.users where id = s.staff_id;
  mine := s.staff_id = u.id;
  show_stock := u.role <> 'STAFF';

  if mine or show_stock then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'item_id', si.item_id, 'name', i.name, 'unit', i.unit,
        'selling_price', si.selling_price_snapshot)
      || case when show_stock then jsonb_build_object(
           'opening_qty', si.opening_qty,
           'added_qty', coalesce((select sum(t.quantity) from public.stock_transfers t
                                  where t.item_id = si.item_id and t.destination = 'BAR'
                                    and t.created_at >= s.opened_at), 0))
         else '{}'::jsonb end
      order by i.name), '[]'::jsonb)
    into items_json
    from public.shift_items si join public.items i on i.id = si.item_id
    where si.shift_id = s.id;
  else
    items_json := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'shift', jsonb_build_object('id', s.id, 'staff_id', s.staff_id, 'staff_name', staff_name,
                                'opened_at', s.opened_at),
    'is_mine', mine,
    'items', items_json);
end
$$;

create function public.get_shift_detail(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  s public.shifts;
  items_json jsonb;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF']);
  select * into s from public.shifts where id = p_shift_id;
  if not found then
    return null;
  end if;
  if u.role = 'STAFF' and (s.staff_id <> u.id or s.status = 'OPEN') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'item_id', si.item_id, 'name', i.name, 'unit', i.unit,
    'opening_qty', si.opening_qty, 'added_qty', si.added_qty, 'closing_qty', si.closing_qty,
    'sold_qty', si.sold_qty, 'selling_price', si.selling_price_snapshot,
    'expected_amount', si.expected_amount) order by i.name), '[]'::jsonb)
  into items_json
  from public.shift_items si join public.items i on i.id = si.item_id
  where si.shift_id = s.id;

  return jsonb_build_object(
    'shift', to_jsonb(s)
      || jsonb_build_object(
           'staff_name', (select name from public.users where id = s.staff_id),
           'reviewed_by_name', (select name from public.users where id = s.reviewed_by)),
    'items', items_json);
end
$$;

create function public.list_shifts(p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u public.users;
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF']);
  return coalesce((
    select jsonb_agg(row_to_json(r)::jsonb order by r.opened_at desc)
    from (
      select s.id, s.staff_id, st.name as staff_name, s.status, s.opened_at, s.closed_at,
             s.expected_revenue, s.actual_cash, s.actual_momo_card, s.variance,
             s.reviewed_at, rv.name as reviewed_by_name
      from public.shifts s
      join public.users st on st.id = s.staff_id
      left join public.users rv on rv.id = s.reviewed_by
      where u.role <> 'STAFF' or s.staff_id = u.id
      order by s.opened_at desc
      limit least(greatest(coalesce(p_limit, 30), 1), 200)
    ) r), '[]'::jsonb);
end
$$;

-- ---------------------------------------------------------------------------
-- Owner dashboard (Africa/Accra is UTC+0 year-round)
-- ---------------------------------------------------------------------------
create function public.dashboard_summary() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u public.users;
  day_start timestamptz := date_trunc('day', now() at time zone 'Africa/Accra') at time zone 'Africa/Accra';
  kitchen_today numeric(12, 2);
  kitchen_prev7 numeric(12, 2);
begin
  u := public.internal_require_role(array['SYSADMIN', 'ADMIN']);

  select coalesce(sum(quantity * unit_cost_snapshot), 0) into kitchen_today
  from public.stock_transfers where destination = 'KITCHEN' and created_at >= day_start;

  select coalesce(sum(quantity * unit_cost_snapshot), 0) into kitchen_prev7
  from public.stock_transfers
  where destination = 'KITCHEN'
    and created_at >= day_start - interval '7 days' and created_at < day_start;

  return jsonb_build_object(
    'stock_value', (select coalesce(round(sum((store_qty + bar_qty) * cost_price), 2), 0)
                    from public.items where is_active),
    'low_stock', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'unit', unit, 'store_qty', store_qty, 'reorder_level', reorder_level)
        order by (store_qty - reorder_level), name)
      from public.items where is_active and store_qty <= reorder_level), '[]'::jsonb),
    'kitchen_today_cost', kitchen_today,
    'kitchen_7day_avg', round(kitchen_prev7 / 7, 2),
    'shifts_today', (
      select jsonb_build_object(
        'count', count(*),
        'expected', coalesce(sum(expected_revenue), 0),
        'actual', coalesce(sum(actual_cash + actual_momo_card), 0),
        'variance', coalesce(sum(variance), 0),
        'flagged', count(*) filter (where status = 'FLAGGED'))
      from public.shifts where status <> 'OPEN' and closed_at >= day_start),
    'needs_review', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'staff_name', st.name, 'status', s.status, 'variance', s.variance,
        'closed_at', s.closed_at) order by s.closed_at desc)
      from public.shifts s join public.users st on st.id = s.staff_id
      where s.status <> 'OPEN' and s.reviewed_at is null), '[]'::jsonb));
end
$$;

-- ---------------------------------------------------------------------------
-- Grants: clients may call the public RPCs; nothing else.
-- ---------------------------------------------------------------------------
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'create_profile(text, text, text)',
    'update_profile(uuid, text, text)',
    'set_user_active(uuid, boolean)',
    'upsert_item(uuid, text, text, text, numeric, numeric, integer, boolean)',
    'record_purchase(uuid, numeric, numeric, text, text)',
    'transfer_stock(uuid, text, numeric, text)',
    'adjust_stock(uuid, text, numeric, text)',
    'open_shift()',
    'close_shift(uuid, jsonb, numeric, numeric, text)',
    'review_shift(uuid, text)',
    'get_open_shift()',
    'get_shift_detail(uuid)',
    'list_shifts(integer)',
    'dashboard_summary()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated, service_role', fn);
  end loop;
end
$$;
