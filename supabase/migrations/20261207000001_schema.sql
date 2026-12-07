-- Hotel Stock & Cash Control: core schema.
-- All money is GHS. Ledger tables are append-only (enforced by triggers below).

-- ---------------------------------------------------------------------------
-- Users (profile 1:1 with auth.users, matched by phone)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  phone text not null unique check (phone ~ '^\+233[0-9]{9}$'), -- E.164, e.g. +233244123456
  role text not null check (role in ('SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF')),
  is_active boolean not null default true,
  created_by uuid references public.users (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
create table public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  category text not null check (category in ('BAR_DRINK', 'KITCHEN_RAW', 'GENERAL')),
  unit text not null check (length(btrim(unit)) > 0),
  cost_price numeric(10, 2) not null default 0 check (cost_price >= 0),
  selling_price numeric(10, 2) check (selling_price is null or selling_price >= 0),
  reorder_level integer not null default 5 check (reorder_level >= 0),
  store_qty numeric(10, 2) not null default 0 check (store_qty >= 0),
  bar_qty numeric(10, 2) not null default 0 check (bar_qty >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index items_name_unit_key on public.items (lower(name), unit);

-- ---------------------------------------------------------------------------
-- Stock-in (purchases). receipt_url holds the Storage object path in `receipts`.
-- ---------------------------------------------------------------------------
create table public.stock_purchases (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete restrict,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  total_cost numeric(10, 2) not null check (total_cost >= 0),
  supplier text,
  receipt_url text,
  recorded_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create index stock_purchases_item_created_idx on public.stock_purchases (item_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Internal transfers (Store -> Bar / Kitchen)
-- ---------------------------------------------------------------------------
create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete restrict,
  destination text not null check (destination in ('BAR', 'KITCHEN')),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost_snapshot numeric(10, 2) not null check (unit_cost_snapshot >= 0),
  issued_by uuid not null references public.users (id),
  received_by_name text,
  created_at timestamptz not null default now()
);
create index stock_transfers_dest_created_idx on public.stock_transfers (destination, created_at desc);
create index stock_transfers_item_created_idx on public.stock_transfers (item_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Shifts (single bar / POS). Only one shift may be OPEN at a time so that
-- opening + added - closing is unambiguous for the shared bar stock.
-- ---------------------------------------------------------------------------
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.users (id),
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED', 'FLAGGED')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  expected_revenue numeric(10, 2) not null default 0,
  actual_cash numeric(10, 2) not null default 0 check (actual_cash >= 0),
  actual_momo_card numeric(10, 2) not null default 0 check (actual_momo_card >= 0),
  variance numeric(10, 2) not null default 0,
  notes text,
  reviewed_by uuid references public.users (id),
  reviewed_at timestamptz,
  review_note text,
  check ((reviewed_by is null) = (reviewed_at is null))
);
create unique index shifts_one_open_key on public.shifts ((true)) where status = 'OPEN';
create index shifts_closed_at_idx on public.shifts (closed_at desc);
create index shifts_staff_idx on public.shifts (staff_id, opened_at desc);

create table public.shift_items (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete restrict,
  opening_qty numeric(10, 2) not null check (opening_qty >= 0),
  added_qty numeric(10, 2) not null default 0 check (added_qty >= 0),
  closing_qty numeric(10, 2) check (closing_qty is null or closing_qty >= 0),
  sold_qty numeric(10, 2) check (sold_qty is null or sold_qty >= 0),
  selling_price_snapshot numeric(10, 2) not null check (selling_price_snapshot >= 0),
  expected_amount numeric(10, 2),
  unique (shift_id, item_id)
);

-- ---------------------------------------------------------------------------
-- Manual corrections (always with a reason) and a general audit trail
-- ---------------------------------------------------------------------------
create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete restrict,
  location text not null check (location in ('STORE', 'BAR')),
  delta numeric(10, 2) not null check (delta <> 0),
  qty_before numeric(10, 2) not null,
  qty_after numeric(10, 2) not null check (qty_after >= 0),
  reason text not null check (length(btrim(reason)) >= 5),
  adjusted_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create index stock_adjustments_item_created_idx on public.stock_adjustments (item_id, created_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.users (id),
  action text not null,
  entity text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- Immutability: staff (and the app) cannot edit or delete history.
-- ---------------------------------------------------------------------------
create function public.forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception '% on % is not allowed: ledger rows are append-only', tg_op, tg_table_name
    using errcode = '42501';
end
$$;

create trigger stock_purchases_immutable before update or delete on public.stock_purchases
  for each row execute function public.forbid_mutation();
create trigger stock_purchases_no_truncate before truncate on public.stock_purchases
  for each statement execute function public.forbid_mutation();

create trigger stock_transfers_immutable before update or delete on public.stock_transfers
  for each row execute function public.forbid_mutation();
create trigger stock_transfers_no_truncate before truncate on public.stock_transfers
  for each statement execute function public.forbid_mutation();

create trigger stock_adjustments_immutable before update or delete on public.stock_adjustments
  for each row execute function public.forbid_mutation();
create trigger stock_adjustments_no_truncate before truncate on public.stock_adjustments
  for each statement execute function public.forbid_mutation();

create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.forbid_mutation();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.forbid_mutation();

-- Shifts: never deleted; once closed, only the one-time review fields may change.
create function public.shifts_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Shifts cannot be deleted' using errcode = '42501';
  end if;

  if old.status <> 'OPEN' then
    if old.reviewed_at is not null then
      raise exception 'Shift is already reviewed and locked' using errcode = '42501';
    end if;
    if (new.id, new.staff_id, new.status, new.opened_at, new.closed_at, new.expected_revenue,
        new.actual_cash, new.actual_momo_card, new.variance, new.notes)
       is distinct from
       (old.id, old.staff_id, old.status, old.opened_at, old.closed_at, old.expected_revenue,
        old.actual_cash, old.actual_momo_card, old.variance, old.notes) then
      raise exception 'A closed shift cannot be edited' using errcode = '42501';
    end if;
  end if;
  return new;
end
$$;

create trigger shifts_guard_trg before update or delete on public.shifts
  for each row execute function public.shifts_guard();
create trigger shifts_no_truncate before truncate on public.shifts
  for each statement execute function public.forbid_mutation();

create function public.shift_items_guard() returns trigger
language plpgsql as $$
declare
  parent_status text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Shift items cannot be deleted' using errcode = '42501';
  end if;
  select status into parent_status from public.shifts where id = old.shift_id;
  if parent_status is distinct from 'OPEN' then
    raise exception 'Items of a closed shift cannot be edited' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger shift_items_guard_trg before update or delete on public.shift_items
  for each row execute function public.shift_items_guard();
create trigger shift_items_no_truncate before truncate on public.shift_items
  for each statement execute function public.forbid_mutation();
