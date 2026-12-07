-- Behavioural tests for roles, RLS and the stock/shift RPCs.
-- Run via: npm run db:test   (spins up nothing; expects a throwaway Postgres, see scripts/db-test.sh)
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned

create schema t;
grant usage on schema t to public;

create function t.assert(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'ASSERT FAILED: %', msg; end if;
end $$;

-- Returns the error message of q, or NULL if it succeeded. Runs as the current role.
create function t.fails(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;

create function t.login(p_phone text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',
    (select auth_user_id::text from public.users where phone = p_phone), false);
  set role authenticated;
end $$;

grant execute on all functions in schema t to public;

-- ----- fixtures (superuser) ------------------------------------------------
do $$
declare a uuid; b uuid; c uuid; d uuid; e uuid; sys uuid; own uuid; mgr uuid;
begin
  insert into auth.users (phone) values ('233200000001') returning id into a;
  insert into auth.users (phone) values ('233200000002') returning id into b;
  insert into auth.users (phone) values ('233200000003') returning id into c;
  insert into auth.users (phone) values ('233200000004') returning id into d;
  insert into auth.users (phone) values ('233200000005') returning id into e;
  insert into public.users (auth_user_id, name, phone, role) values (a, 'Dev', '+233200000001', 'SYSADMIN') returning id into sys;
  insert into public.users (auth_user_id, name, phone, role, created_by) values (b, 'Homiah', '+233200000002', 'ADMIN', sys) returning id into own;
  insert into public.users (auth_user_id, name, phone, role, created_by) values (c, 'Store Mgr', '+233200000003', 'MANAGER', own) returning id into mgr;
  insert into public.users (auth_user_id, name, phone, role, created_by) values (d, 'Bar Ama', '+233200000004', 'STAFF', mgr);
  insert into public.users (auth_user_id, name, phone, role, created_by) values (e, 'Bar Kofi', '+233200000005', 'STAFF', mgr);
end $$;

\i supabase/seed.sql

-- ----- hierarchy ------------------------------------------------------------
select t.login('+233200000003'); -- MANAGER
do $$ begin
  perform t.assert(t.fails($q$select public.create_profile('X','+233240000001','ADMIN')$q$) is not null, 'manager must not create ADMIN');
  perform t.assert(t.fails($q$select public.create_profile('X','+233240000001','MANAGER')$q$) is not null, 'manager must not create MANAGER');
  perform t.assert(t.fails($q$select public.create_profile('X','0240000001','STAFF')$q$) is not null, 'phone must be E.164');
  perform t.assert((select count(*) from public.users where role in ('ADMIN','SYSADMIN','MANAGER') and id <> public.app_user_id()) = 0, 'manager sees only STAFF (and self)');
  perform public.create_profile('New Staff', '+233240000002', 'STAFF');
end $$;
reset role;

select t.login('+233200000002'); -- ADMIN
do $$ begin
  perform t.assert(t.fails($q$select public.create_profile('X','+233240000003','ADMIN')$q$) is not null, 'admin must not create ADMIN');
  perform t.assert((select count(*) from public.users where role = 'SYSADMIN') = 0, 'admin must not see SYSADMIN');
  perform public.create_profile('New Mgr', '+233240000004', 'MANAGER');
end $$;
reset role;

select t.login('+233200000001'); -- SYSADMIN
do $$ begin
  perform public.create_profile('Co-owner', '+233240000005', 'ADMIN');
  perform t.assert((select count(*) from public.users) = 8, 'sysadmin sees everyone');
end $$;
reset role;

-- ----- STAFF cannot reach cost data or write directly ---------------------
select t.login('+233200000004'); -- STAFF
do $$ begin
  perform t.assert((select count(*) from public.items) = 0, 'staff must not read items (cost_price)');
  perform t.assert((select count(*) from public.staff_items) = 11, 'staff reads priced catalog via view');
  perform t.assert(not exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='staff_items' and column_name in ('cost_price','store_qty','bar_qty')),
    'staff_items must not expose cost/qty');
  perform t.assert((select count(*) from public.shifts) = 0, 'staff must not read shifts directly');
  perform t.assert((select count(*) from public.stock_purchases) = 0, 'staff must not read purchases');
  perform t.assert(t.fails($q$update public.items set cost_price = 1$q$) is not null, 'no direct updates');
  perform t.assert(t.fails($q$insert into public.stock_purchases(item_id,quantity,unit_cost,total_cost,recorded_by) select id,1,1,1,public.app_user_id() from public.staff_items limit 1$q$) is not null, 'no direct inserts');
  perform t.assert(t.fails($q$select public.record_purchase((select id from public.staff_items limit 1), 1, 1)$q$) is not null, 'staff cannot record purchases');
  perform t.assert(t.fails($q$select public.dashboard_summary()$q$) is not null, 'staff cannot see dashboard');
end $$;
reset role;

-- ----- purchases + weighted cost -----------------------------------------
select t.login('+233200000003'); -- MANAGER
do $$
declare club uuid; before_qty numeric; new_cost numeric;
begin
  select id, store_qty into club, before_qty from public.items where name = 'Club Beer 625ml';
  perform public.record_purchase(club, 96, 16.00, 'Accra Brewery', 'receipts/x.jpg');
  select cost_price into new_cost from public.items where id = club;
  -- on hand 96 store + 24 bar = 120 @14.00, buying 96 @16.00 => (1680 + 1536)/216 = 14.89
  perform t.assert(new_cost = 14.89, 'weighted average cost, got ' || new_cost);
  perform t.assert((select store_qty from public.items where id = club) = before_qty + 96, 'store_qty incremented');
  perform t.assert(t.fails(format('select public.record_purchase(%L, 0, 1)', club)) is not null, 'qty must be positive');
end $$;
reset role;

-- ----- transfers ---------------------------------------------------------
select t.login('+233200000003');
do $$
declare club uuid; rice uuid;
begin
  select id into club from public.items where name = 'Club Beer 625ml';
  select id into rice from public.items where name = 'Jasmine Rice 25kg';
  perform t.assert(t.fails(format('select public.transfer_stock(%L, ''BAR'', 99999, ''x'')', club)) is not null, 'overdraw rejected');
  perform t.assert(t.fails(format('select public.transfer_stock(%L, ''BAR'', 1, ''x'')', rice)) is not null, 'unpriced item cannot go to bar');
  perform public.transfer_stock(rice, 'KITCHEN', 1, 'Chef Yaw');
  perform t.assert((select store_qty from public.items where id = rice) = 5, 'kitchen transfer deducts store');
  perform t.assert((select bar_qty from public.items where id = rice) = 0, 'kitchen transfer does not touch bar');
end $$;
reset role;

-- ----- adjustments --------------------------------------------------------
select t.login('+233200000003');
do $$
declare water uuid;
begin
  select id into water from public.items where name = 'Voltic Water 500ml';
  perform t.assert(t.fails(format('select public.adjust_stock(%L, ''STORE'', -1, ''x'')', water)) is not null, 'reason required');
  perform public.adjust_stock(water, 'STORE', -2, 'Two crates broken in delivery');
  perform t.assert((select store_qty from public.items where id = water) = 118, 'adjustment applied');
  perform t.assert(t.fails(format('select public.adjust_stock(%L, ''STORE'', -9999, ''way too many'')', water)) is not null, 'cannot go negative');
end $$;
reset role;

-- ----- shift flow ---------------------------------------------------------
select t.login('+233200000004'); -- STAFF Ama opens
do $$
declare s public.shifts; g jsonb;
begin
  s := public.open_shift();
  perform t.assert(s.status = 'OPEN', 'shift opens');
  perform t.assert(t.fails('select public.open_shift()') is not null, 'second open shift rejected');
  g := public.get_open_shift();
  perform t.assert((g->>'is_mine')::boolean, 'is_mine');
  perform t.assert(jsonb_array_length(g->'items') = 11, 'staff sees 11 items');
  perform t.assert(not (g->'items'->0 ? 'opening_qty'), 'blind count: staff must not see opening qty');
end $$;
reset role;

select t.login('+233200000003'); -- MANAGER moves stock to bar mid-shift
do $$
declare club uuid;
begin
  select id into club from public.items where name = 'Club Beer 625ml';
  perform public.transfer_stock(club, 'BAR', 12, 'Ama');
  perform t.assert(t.fails(format('select public.adjust_stock(%L, ''BAR'', 1, ''recount in bar'')', club)) is not null, 'bar adjust blocked during open shift');
  perform t.assert((public.get_open_shift()->'items'->0 ? 'opening_qty'), 'manager sees stock');
end $$;
reset role;

select t.login('+233200000005'); -- other STAFF cannot close Ama's shift
do $$
declare sid uuid;
begin
  select id into sid from public.shifts where status = 'OPEN';
  perform t.assert(t.fails(format('select public.close_shift(%L, ''[]''::jsonb, 0, 0)', sid)) is not null, 'cannot close others shift');
end $$;
reset role;

-- MANAGER may close someone else's shift on their behalf: the ownership check must pass,
-- so the call fails only on the (empty) counts, not with the staff-only message.
select t.login('+233200000003');
do $$
declare sid uuid; msg text;
begin
  select id into sid from public.shifts where status = 'OPEN';
  msg := t.fails(format('select public.close_shift(%L, ''[]''::jsonb, 0, 0)', sid));
  perform t.assert(msg is not null and msg not like '%can only close%', 'manager may close on behalf of staff');
end $$;
reset role;

-- Build count payloads as superuser (needs real quantities), then submit as Ama.
create function t.counts(p_club_sold numeric, p_star_sold numeric) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('item_id', si.item_id,
    'closing_qty', si.opening_qty
      + coalesce((select sum(tr.quantity) from public.stock_transfers tr
                  where tr.item_id = si.item_id and tr.destination = 'BAR'
                    and tr.created_at >= (select opened_at from public.shifts where id = si.shift_id)), 0)
      - case i.name when 'Club Beer 625ml' then p_club_sold when 'Star Beer 625ml' then p_star_sold else 0 end))
  from public.shift_items si join public.items i on i.id = si.item_id
  where si.shift_id = (select id from public.shifts where status = 'OPEN')
$$;

\o /dev/null
select set_config('t.shift_id', (select id::text from public.shifts where status = 'OPEN'), false);
select set_config('t.counts_ok', t.counts(10, 4)::text, false);
select set_config('t.counts_over', t.counts(-1, 4)::text, false);
select set_config('t.counts_missing', (select (jsonb_agg(e))::text from (
  select e from jsonb_array_elements(t.counts(10, 4)) with ordinality x(e, n) where n > 1) q), false);
select set_config('t.club_id', (select id::text from public.items where name = 'Club Beer 625ml'), false);

\o
select t.login('+233200000004');
do $$
declare
  sid uuid := current_setting('t.shift_id')::uuid;
  s public.shifts;
begin
  perform t.assert(t.fails(format('select public.close_shift(%L, %L::jsonb, 0, 0)', sid, current_setting('t.counts_missing'))) is not null, 'every item must be counted');
  perform t.assert(t.fails(format('select public.close_shift(%L, %L::jsonb, 0, 0)', sid, current_setting('t.counts_over'))) is not null, 'closing above available rejected');
  perform t.assert(t.fails(format('select public.close_shift(%L, %L::jsonb, -1, 0)', sid, current_setting('t.counts_ok'))) is not null, 'negative cash rejected');
  perform t.assert(public.get_open_shift() is not null, 'failed closes leave shift open');

  -- sold 10 Club + 4 Star @ 25 = 350 expected; collected 200 + 100 = 300 => -50 shortage
  s := public.close_shift(sid, current_setting('t.counts_ok')::jsonb, 200, 100, 'Busy night');
  perform t.assert(s.status = 'FLAGGED', 'shortage flags shift, got ' || s.status);
  perform t.assert(s.expected_revenue = 350, 'expected revenue 350, got ' || s.expected_revenue);
  perform t.assert(s.variance = -50, 'variance -50, got ' || s.variance);
  perform t.assert(t.fails(format('select public.close_shift(%L, %L::jsonb, 1, 1)', sid, current_setting('t.counts_ok'))) is not null, 'cannot close twice');
  perform t.assert(public.get_shift_detail(sid) -> 'shift' ->> 'status' = 'FLAGGED', 'staff can read own closed shift');
end $$;
reset role;

-- bar stock now equals the physical count; kitchen cost is logged
do $$
begin
  perform t.assert((select bar_qty from public.items where name = 'Club Beer 625ml') = 24 + 12 - 10, 'bar_qty = closing count');
  perform t.assert((select bar_qty from public.items where name = 'Star Beer 625ml') = 24 - 4, 'bar_qty star');
end $$;

-- ----- immutability & sign-off --------------------------------------------
do $$
declare sid uuid := current_setting('t.shift_id')::uuid;
begin
  perform t.assert(t.fails(format('update public.shifts set variance = 0 where id = %L', sid)) is not null, 'closed shift cannot be edited (even by superuser)');
  perform t.assert(t.fails(format('delete from public.shifts where id = %L', sid)) is not null, 'shift cannot be deleted');
  perform t.assert(t.fails('update public.stock_purchases set quantity = 1') is not null, 'purchases immutable');
  perform t.assert(t.fails('delete from public.stock_transfers') is not null, 'transfers immutable');
  perform t.assert(t.fails('delete from public.audit_log') is not null, 'audit immutable');
  perform t.assert(t.fails('truncate public.stock_adjustments') is not null, 'adjustments cannot be truncated');
  perform t.assert(t.fails(format('update public.shift_items set closing_qty = 0 where shift_id = %L', sid)) is not null, 'closed shift items locked');
end $$;

select t.login('+233200000004'); -- STAFF cannot sign off
do $$ begin
  perform t.assert(t.fails(format('select public.review_shift(%L, ''looks fine ok'')', current_setting('t.shift_id'))) is not null, 'staff cannot review');
end $$;
reset role;

select t.login('+233200000002'); -- ADMIN (owner) can view but cannot sign off
do $$ begin
  perform t.assert(t.fails(format('select public.review_shift(%L, ''owner sign off ok'')', current_setting('t.shift_id'))) is not null, 'owner cannot review');
end $$;
reset role;

select t.login('+233200000001'); -- SYSADMIN cannot sign off either
do $$ begin
  perform t.assert(t.fails(format('select public.review_shift(%L, ''sysadmin sign off ok'')', current_setting('t.shift_id'))) is not null, 'sysadmin cannot review');
end $$;
reset role;

select t.login('+233200000003'); -- MANAGER signs off
do $$
declare sid uuid := current_setting('t.shift_id')::uuid; s public.shifts;
begin
  perform t.assert(t.fails(format('select public.review_shift(%L, null)', sid)) is not null, 'flagged shift needs a note');
  s := public.review_shift(sid, 'Ama explained: voided 2 bottles, will repay');
  perform t.assert(s.reviewed_at is not null and s.reviewed_by = public.app_user_id(), 'reviewed');
  perform t.assert(t.fails(format('select public.review_shift(%L, ''second sign off ok'')', sid)) is not null, 'cannot review twice');
  perform t.assert(jsonb_array_length(public.list_shifts(10)) = 1, 'manager lists shifts');
end $$;
reset role;

-- ----- dashboard ----------------------------------------------------------
select t.login('+233200000002'); -- ADMIN
do $$
declare d jsonb;
begin
  d := public.dashboard_summary();
  perform t.assert((d -> 'shifts_today' ->> 'flagged')::int = 1, 'dashboard counts flagged shift');
  perform t.assert((d -> 'shifts_today' ->> 'variance')::numeric = -50, 'dashboard variance');
  perform t.assert((d ->> 'kitchen_today_cost')::numeric = 520, 'kitchen cost today = 1 bag rice @520, got ' || (d ->> 'kitchen_today_cost'));
  perform t.assert(jsonb_array_length(d -> 'needs_review') = 0, 'nothing left to review');
  perform t.assert((d ->> 'stock_value')::numeric > 0, 'stock value');
  perform t.assert(jsonb_array_length(d -> 'low_stock') >= 0, 'low_stock list');
  perform t.assert((select count(*) from public.audit_log) > 5, 'owner reads audit log');
end $$;
reset role;

select t.login('+233200000003'); -- MANAGER cannot
do $$ begin
  perform t.assert(t.fails('select public.dashboard_summary()') is not null, 'manager has no dashboard');
  perform t.assert((select count(*) from public.audit_log) = 0, 'manager cannot read audit log');
end $$;
reset role;

-- ----- deactivation ------------------------------------------------------
select t.login('+233200000002');
do $$
declare staff_id uuid;
begin
  select id into staff_id from public.users where phone = '+233200000005';
  perform public.set_user_active(staff_id, false);
  perform t.assert(t.fails(format('select public.set_user_active(%L, false)', public.app_user_id())) is not null, 'cannot deactivate self');
end $$;
reset role;

select t.login('+233200000005'); -- deactivated Kofi is locked out immediately
do $$ begin
  perform t.assert(t.fails('select public.open_shift()') is not null, 'deactivated user cannot open shift');
  perform t.assert((select count(*) from public.staff_items) = 0, 'deactivated user sees nothing');
  perform t.assert((select count(*) from public.users) = 0, 'deactivated user cannot read users');
end $$;
reset role;

-- ----- optional email on people ------------------------------------------
select set_config('t.ama', (select id::text from public.users where phone = '+233200000004'), false);
select set_config('t.kofi', (select id::text from public.users where phone = '+233200000005'), false);
select set_config('t.owner', (select id::text from public.users where phone = '+233200000002'), false);

select t.login('+233200000003'); -- MANAGER
do $$
begin
  perform public.set_user_email(current_setting('t.ama')::uuid, 'Ama@Example.com');
  perform t.assert((select email from public.users where id = current_setting('t.ama')::uuid) = 'ama@example.com', 'email stored lowercase');
  perform t.assert(t.fails(format('select public.set_user_email(%L, ''ama@example.com'')', current_setting('t.kofi'))) is not null, 'email must be unique');
  perform t.assert(t.fails(format('select public.set_user_email(%L, ''owner@example.com'')', current_setting('t.owner'))) is not null, 'manager cannot set an ADMIN email');
  perform t.assert(t.fails(format('select public.set_user_email(%L, ''not-an-email'')', current_setting('t.ama'))) is not null, 'invalid email rejected');
  perform t.assert(t.fails($q$select public.create_profile('Email Test', '+233240000010', 'STAFF', 'nope')$q$) is not null, 'create_profile rejects a bad email');
  perform public.create_profile('Email Staff', '+233240000011', 'STAFF', 'Staff.Two@Example.com');
  perform t.assert((select email from public.users where phone = '+233240000011') = 'staff.two@example.com', 'create_profile stores email lowercase');
end $$;
reset role;

\echo ALL DB TESTS PASSED
