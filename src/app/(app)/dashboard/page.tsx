import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChefHat, ChevronRight, CircleAlert, Package, Wallet } from "lucide-react";
import { SectionHeader, ToneBadge } from "@/components/kit";
import { VarianceText } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { formatGhs } from "@/lib/calculations";
import { formatDateTime, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { DashboardSummary } from "@/types/database";
import { StockList, type StockItem } from "../inventory/stock-list";

export default async function DashboardPage() {
  await requireProfile(["SYSADMIN", "ADMIN"]);
  const supabase = await createClient();

  const [summaryRes, itemsRes] = await Promise.all([
    supabase.rpc("dashboard_summary"),
    supabase
      .from("items")
      .select("id, name, category, unit, store_qty, bar_qty, reorder_level, is_active")
      .eq("is_active", true)
      .order("name"),
  ]);
  const s = summaryRes.data as DashboardSummary | null;
  if (!s) {
    return <p className="text-destructive">Could not load the dashboard. Pull to refresh.</p>;
  }

  const expected = Number(s.shifts_today.expected);
  const collected = Number(s.shifts_today.actual);
  const variance = Number(s.shifts_today.variance);
  const kitchenToday = Number(s.kitchen_today_cost);
  const kitchenAvg = Number(s.kitchen_7day_avg);
  const kitchenAbove = kitchenToday > kitchenAvg;
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Accra",
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm font-medium text-muted-foreground">{today}</p>
        <h1 className="text-2xl font-bold tracking-tight">Today</h1>
      </div>

      {/* Cash hero: one clear number, the rest supports it */}
      <section aria-labelledby="cash" className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-primary-foreground">
        <div className="flex items-center justify-between gap-3">
          <p id="cash" className="flex items-center gap-2 text-sm font-medium opacity-80">
            <Wallet className="size-4" aria-hidden />
            Cash collected
          </p>
          {s.shifts_today.count > 0 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold",
                variance < 0 ? "bg-destructive/25 text-primary-foreground" : "bg-success/25 text-primary-foreground",
              )}
            >
              {variance < 0 ? <CircleAlert className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
              {variance < 0 ? "Shortage" : variance > 0 ? "Over" : "Balanced"}
            </span>
          )}
        </div>
        <div>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{formatGhs(collected)}</p>
          <p className="mt-1 text-sm opacity-80 tabular-nums">
            {s.shifts_today.count === 0
              ? "No shifts closed yet today"
              : `Expected ${formatGhs(expected)} from ${s.shifts_today.count} shift${s.shifts_today.count > 1 ? "s" : ""}`}
          </p>
        </div>
        {s.shifts_today.count > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-primary-foreground/15 pt-3">
            <span className="text-sm opacity-80">Difference</span>
            <span className={cn("text-lg font-bold tabular-nums", variance < 0 ? "text-red-300" : variance > 0 ? "text-amber-200" : "")}>
              {variance > 0 ? "+" : ""}
              {formatGhs(variance)}
            </span>
          </div>
        )}
      </section>

      {/* Two small stats side by side, so nothing needs sideways scrolling */}
      <section aria-label="Stock and kitchen" className="grid grid-cols-2 gap-3">
        <Card className="gap-2 p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ChefHat className="size-3.5" aria-hidden />
            Kitchen today
          </p>
          <p className="text-lg font-bold tabular-nums sm:text-xl">{formatGhs(kitchenToday)}</p>
          {kitchenAvg > 0 ? (
            <p className={cn("text-xs font-medium", kitchenAbove ? "text-destructive" : "text-success")}>
              {kitchenAbove ? "Above" : "Below"} 7-day avg of {formatGhs(kitchenAvg)}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No 7-day history yet</p>
          )}
        </Card>
        <Card className="gap-2 p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Package className="size-3.5" aria-hidden />
            Stock value
          </p>
          <p className="text-lg font-bold tabular-nums sm:text-xl">{formatGhs(Number(s.stock_value))}</p>
          <p className="text-xs text-muted-foreground">at purchase cost</p>
        </Card>
      </section>

      {/* Sign-off: each row is one big tap target */}
      <section aria-labelledby="review" className="flex flex-col gap-3">
        <SectionHeader
          id="review"
          title="Waiting for manager sign-off"
          action={
            s.needs_review.length > 0 ? <ToneBadge tone="warning">{s.needs_review.length}</ToneBadge> : undefined
          }
        />
        {s.needs_review.length === 0 ? (
          <Card className="flex-row items-center gap-3 p-4">
            <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
            <p className="text-sm font-medium">Every closed shift is signed off.</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {s.needs_review.map((r) => {
              const flagged = r.status === "FLAGGED";
              return (
                <li key={r.id}>
                  <Link
                    href={`/shifts/${r.id}`}
                    className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Card
                      className={cn(
                        "gap-3 border-l-4 p-4 transition-colors group-hover:bg-muted/50",
                        flagged ? "border-l-destructive" : "border-l-success",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{r.staff_name}</p>
                          <p className="text-sm text-muted-foreground">Closed {formatDateTime(r.closed_at)}</p>
                        </div>
                        <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        {flagged ? (
                          <ToneBadge tone="danger">
                            <CircleAlert aria-hidden />
                            Shortage
                          </ToneBadge>
                        ) : (
                          <ToneBadge tone="success">
                            <CheckCircle2 aria-hidden />
                            No shortage
                          </ToneBadge>
                        )}
                        <VarianceText value={Number(r.variance)} className="text-base" />
                      </div>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="low-stock" className="flex flex-col gap-3">
        <SectionHeader id="low-stock" title="Low stock" />
        {s.low_stock.length === 0 ? (
          <Card className="p-4">
            <p className="text-sm text-muted-foreground">Everything is above its reorder level.</p>
          </Card>
        ) : (
          <Card className="gap-0 py-0">
            <ul className="divide-y divide-border">
              {s.low_stock.map((i) => {
                const level = Number(i.reorder_level);
                const pct = level > 0 ? Math.min(100, Math.round((Number(i.store_qty) / level) * 100)) : 0;
                return (
                  <li key={i.id} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate font-medium">{i.name}</p>
                      <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-label={`${i.name} stock level`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className="h-full rounded-full bg-warning" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-sm tabular-nums">
                      <span className="font-semibold text-warning">
                        {formatQty(i.store_qty)} {i.unit} left
                      </span>
                      <span className="text-muted-foreground"> · alert at {formatQty(level)}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>

      <section aria-labelledby="lookup" className="flex flex-col gap-3">
        <SectionHeader id="lookup" title="Quick stock lookup" />
        <StockList items={(itemsRes.data ?? []) as StockItem[]} />
      </section>
    </div>
  );
}
