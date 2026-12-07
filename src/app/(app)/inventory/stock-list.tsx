"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatQty } from "@/lib/format";
import type { ItemCategory } from "@/types/database";

export type StockItem = {
  id: string;
  name: string;
  category: ItemCategory;
  unit: string;
  store_qty: number;
  bar_qty: number;
  reorder_level: number;
  is_active: boolean;
};

const CATEGORY_LABEL: Record<ItemCategory, string> = {
  BAR_DRINK: "Bar",
  KITCHEN_RAW: "Kitchen",
  GENERAL: "General",
};

export function StockList({ items }: { items: StockItem[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? items.filter((i) => i.name.toLowerCase().includes(needle)) : items;
  }, [items, q]);

  return (
    <div className="space-y-3">
      <Input
        type="search"
        inputMode="search"
        placeholder="Search stock…"
        aria-label="Search stock"
        className="h-12 text-base"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="space-y-2">
        {shown.map((i) => {
          const low = i.store_qty <= i.reorder_level;
          return (
            <li key={i.id}>
              <Card>
                <CardContent className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{i.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {CATEGORY_LABEL[i.category]} · per {i.unit}
                      {!i.is_active && " · inactive"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">Store</p>
                      <p className="text-lg font-semibold tabular-nums">{formatQty(i.store_qty)}</p>
                    </div>
                    {i.category !== "KITCHEN_RAW" && (
                      <div>
                        <p className="text-xs text-muted-foreground">Bar</p>
                        <p className="text-lg font-semibold tabular-nums">{formatQty(i.bar_qty)}</p>
                      </div>
                    )}
                    {low && i.is_active && <Badge variant="destructive">Low</Badge>}
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="py-6 text-center text-muted-foreground">No items match “{q}”.</p>}
    </div>
  );
}
