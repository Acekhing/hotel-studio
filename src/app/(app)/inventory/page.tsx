import { createClient } from "@/lib/supabase/server";
import { StockList, type StockItem } from "./stock-list";

export default async function InventoryPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("items")
    .select("id, name, category, unit, store_qty, bar_qty, reorder_level, is_active")
    .order("name");

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Stock</h1>
      <StockList items={(data ?? []) as StockItem[]} />
    </div>
  );
}
