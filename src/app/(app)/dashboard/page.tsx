import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChefHat, ChevronRight, CircleAlert, Package, Wallet } from "lucide-react";
import { PageTitle, SectionHeader, ToneBadge } from "@/components/kit";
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

  const variance = Number(s.shifts_today.variance);
  const kitchenAvg = Number(s.kitchen_7day_avg);
  const kitchenAbove = Number(s.kitchen_today_cost) > kitchenAvg;
  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Accra",
  });

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Today" subtitle={today} />

      <section aria-label="Today at a glance" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex w-max gap-3 md:grid md:w-full md:grid-cols-3">
          <Kpi
            icon={<Wallet className="size-4" aria-hidden />}
            label="Cash: collected vs expected"
            value={formatGhs(Number(s.shifts_today.actual))}
            sub={`of ${formatGhs(Number(s.shifts_today.expected))} expected`}
            badge={
              s.shifts_today.count === 0 ? (
                <ToneBadge className="text-sm">No shifts closed yet</ToneBadge>
              ) : (
                <ToneBadge tone={variance < 0 ? "danger" : variance > 0 ? "warning" : "success"} className="text-sm">
                  {variance > 0 ? "+" : ""}
                  {formatGhs(variance)} difference
                </ToneBadge>
              )
            }
          />
          <Kpi
            icon={<ChefHat className="size-4" aria-hidden />}
            label="Kitchen usage today"
            value={formatGhs(Number(s.kitchen_today_cost))}
            sub={`7-day daily average ${formatGhs(kitchenAvg)}`}
            badge={
              kitchenAvg > 0 ? (
                <ToneBadge tone={kitchenAbove ? "danger" : "success"} className="text-sm">
                  {kitchenAbove ? "Above average" : "Below average"}
                </ToneBadge>
              ) : null
            }
          />
          <Kpi
            icon={<Package className="size-4" aria-hidden />}
            label="Stock on hand"
            value={formatGhs(Number(s.stock_value))}
            sub="at purchase cost"
            badge={
              s.low_stock.length > 0 ? (
                <ToneBadge tone="warning" className="text-sm">
                  {s.low_stock.length} low
                </ToneBadge>
              ) : (
                <ToneBadge tone="success" className="text-sm">
                  Stock levels OK
                </ToneBadge>
              )
            }
          />
        </div>
      </section>

      <section aria-labelledby="review" className="flex flex-col gap-3">
        <SectionHeader id="review" title="Waiting for manager sign-off" />
        {s.needs_review.length === 0 ? (
          <Card className="flex-row items-center gap-3 p-4">
            <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
            <p className="font-medium">All closed shifts are signed off.</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {s.needs_review.map((r) => {
              const flagged = r.status === "FLAGGED";
              return (
                <li key={r.id}>
                  <Link href={`/shifts/${r.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                    <Card
                      className={cn(
                        "flex-row items-center justify-between gap-3 border-l-4 p-4 transition-colors hover:bg-muted/50",
                        flagged ? "border-l-destructive" : "border-l-success",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.staff_name}</p>
                        <p className="text-sm text-muted-foreground">Closed {formatDateTime(r.closed_at)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col items-end gap-1">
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
                          <VarianceText value={Number(r.variance)} className="text-sm" />
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-sm font-semibold">
                          Review
                          <ChevronRight className="size-4" aria-hidden />
                        </span>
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
        <SectionHeader id="low-stock" title="Low stock watchlist" />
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
                    <div className="flex items-center gap-3">
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label={`${i.name} stock level`}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="h-full rounded-full bg-warning" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="shrink-0 text-sm tabular-nums">
                        <span className="font-semibold text-warning">
                          {formatQty(i.store_qty)} {i.unit} left
                        </span>
                        <span className="text-muted-foreground"> (alert at {formatQty(level)})</span>
                      </p>
                    </div>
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

function Kpi({
  icon,
  label,
  value,
  sub,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  badge?: React.ReactNode;
}) {
  return (
    <Card className="w-72 gap-3 p-4 md:w-auto">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      <div>
        <p className="text-3xl font-bold tracking-tight tabular-nums">{value}</p>
        <p className="text-sm text-muted-foreground tabular-nums">{sub}</p>
      </div>
      {badge && <div>{badge}</div>}
    </Card>
  );
}
