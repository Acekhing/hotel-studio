-- Access model:
--   * Clients (anon / authenticated) can only SELECT, and only what their role allows.
--   * Every write goes through SECURITY DEFINER functions (next migration) that check
--     the caller's role, validate input, and write an audit row.
--   * STAFF never read items / shifts / shift_items directly: they get a cost-free view
--     and RPCs that run a blind closing count.

-- ---------------------------------------------------------------------------
-- Caller helpers (SECURITY DEFINER so policies do not recurse into users RLS)
-- ---------------------------------------------------------------------------
create function public.app_user_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.users where auth_user_id = auth.uid() and is_active
$$;

create function public.app_role() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select role from public.users where auth_user_id = auth.uid() and is_active
$$;

revoke all on function public.app_user_id() from public, anon;
revoke all on function public.app_role() from public, anon;
grant execute on function public.app_user_id() to authenticated, service_role;
grant execute on function public.app_role() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Lock everything down, then grant read access back selectively
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.items enable row level security;
alter table public.stock_purchases enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.shifts enable row level security;
alter table public.shift_items enable row level security;
alter table public.stock_adjustments enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

grant select on public.users, public.items, public.stock_purchases, public.stock_transfers,
  public.shifts, public.shift_items, public.stock_adjustments, public.audit_log
  to authenticated;

-- users: SYSADMIN sees all; ADMIN sees ADMIN/MANAGER/STAFF; MANAGER sees STAFF; everyone sees self.
create policy users_select on public.users for select to authenticated using (
  id = public.app_user_id()
  or case public.app_role()
       when 'SYSADMIN' then true
       when 'ADMIN' then role in ('ADMIN', 'MANAGER', 'STAFF')
       when 'MANAGER' then role = 'STAFF'
       else false
     end
);

-- items carry cost_price: STAFF must not read them (they use staff_items below).
create policy items_select on public.items for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy stock_purchases_select on public.stock_purchases for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy stock_transfers_select on public.stock_transfers for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy shifts_select on public.shifts for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy shift_items_select on public.shift_items for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy stock_adjustments_select on public.stock_adjustments for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy audit_log_select on public.audit_log for select to authenticated using (
  public.app_role() in ('SYSADMIN', 'ADMIN')
);

-- ---------------------------------------------------------------------------
-- Cost-free catalog for STAFF. Runs with the view owner's rights on purpose
-- (that is how the cost columns are hidden); it is gated by app_role() instead.
-- ---------------------------------------------------------------------------
create view public.staff_items as
  select id, name, category, unit, selling_price
  from public.items
  where is_active
    and selling_price is not null
    and public.app_role() is not null;

revoke all on public.staff_items from anon, authenticated;
grant select on public.staff_items to authenticated;

-- ---------------------------------------------------------------------------
-- Supplier receipt photos (private bucket; managers/owners only; no edit/delete)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 8388608,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy receipts_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'receipts' and public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);

create policy receipts_select on storage.objects for select to authenticated using (
  bucket_id = 'receipts' and public.app_role() in ('SYSADMIN', 'ADMIN', 'MANAGER')
);
