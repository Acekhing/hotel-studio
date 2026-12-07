// Hand-maintained row types mirroring supabase/migrations. Regenerate with
// `npx supabase gen types typescript --project-id yrmnqnbexcctryhcyyud` once the CLI is logged in.

export type Role = "SYSADMIN" | "ADMIN" | "MANAGER" | "STAFF";
export type ItemCategory = "BAR_DRINK" | "KITCHEN_RAW" | "GENERAL";
export type ShiftStatus = "OPEN" | "CLOSED" | "FLAGGED";

export type UserRow = {
  id: string;
  auth_user_id: string | null;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
};

export type ItemRow = {
  id: string;
  name: string;
  category: ItemCategory;
  unit: string;
  cost_price: number;
  selling_price: number | null;
  reorder_level: number;
  store_qty: number;
  bar_qty: number;
  is_active: boolean;
  updated_at: string;
};

export type PurchaseRow = {
  id: string;
  item_id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  supplier: string | null;
  receipt_url: string | null;
  recorded_by: string;
  created_at: string;
};

export type TransferRow = {
  id: string;
  item_id: string;
  destination: "BAR" | "KITCHEN";
  quantity: number;
  unit_cost_snapshot: number;
  issued_by: string;
  received_by_name: string | null;
  created_at: string;
};

export type AdjustmentRow = {
  id: string;
  item_id: string;
  location: "STORE" | "BAR";
  delta: number;
  qty_before: number;
  qty_after: number;
  reason: string;
  adjusted_by: string;
  created_at: string;
};

export type ShiftSummary = {
  id: string;
  staff_id: string;
  staff_name: string;
  status: ShiftStatus;
  opened_at: string;
  closed_at: string | null;
  expected_revenue: number;
  actual_cash: number;
  actual_momo_card: number;
  variance: number;
  reviewed_at: string | null;
  reviewed_by_name: string | null;
};

export type OpenShift = {
  shift: { id: string; staff_id: string; staff_name: string; opened_at: string };
  is_mine: boolean;
  items: {
    item_id: string;
    name: string;
    unit: string;
    selling_price: number;
    opening_qty?: number;
    added_qty?: number;
  }[];
};

export type ShiftDetail = {
  shift: ShiftSummary & { notes: string | null; review_note: string | null };
  items: {
    item_id: string;
    name: string;
    unit: string;
    opening_qty: number;
    added_qty: number;
    closing_qty: number | null;
    sold_qty: number | null;
    selling_price: number;
    expected_amount: number | null;
  }[];
};

export type DashboardSummary = {
  stock_value: number;
  low_stock: { id: string; name: string; unit: string; store_qty: number; reorder_level: number }[];
  kitchen_today_cost: number;
  kitchen_7day_avg: number;
  shifts_today: { count: number; expected: number; actual: number; variance: number; flagged: number };
  needs_review: { id: string; staff_name: string; status: ShiftStatus; variance: number; closed_at: string }[];
};
