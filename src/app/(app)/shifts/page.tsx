import Link from "next/link";
import { ChevronRight, Clock, UserRound } from "lucide-react";
import { PageTitle, SectionHeader } from "@/components/kit";
import { ShiftStatusBadge, VarianceText } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { formatGhs } from "@/lib/calculations";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { OpenShift, ShiftSummary } from "@/types/database";
import { ReconcileForm } from "./reconcile-form";
import { StartShiftButton } from "./start-shift-button";

export default async function ShiftsPage() {
  const me = await requireProfile();
  const supabase = await createClient();

  const [openRes, listRes] = await Promise.all([
    supabase.rpc("get_open_shift"),
    supabase.rpc("list_shifts", { p_limit: 20 }),
  ]);
  const open = openRes.data as OpenShift | null;
  const shifts = ((listRes.data ?? []) as ShiftSummary[]).filter((s) => s.status !== "OPEN");
  // Staff close only their own shift. Managers and owners can close any shift on behalf of the person who opened it.
  const canClose = Boolean(open && (open.is_mine || me.role !== "STAFF"));
  const closingForOthers = Boolean(open && !open.is_mine && canClose);
  const isStaff = me.role === "STAFF";

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Shifts" />

      {!open && (
        <Card className="gap-3 p-4">
          <div>
            <p className="text-lg font-semibold">No shift is open</p>
            <p className="text-sm text-muted-foreground">Start your shift when you take over the bar.</p>
          </div>
          <StartShiftButton />
        </Card>
      )}

      {open && (
        <div className="flex flex-col gap-3 rounded-xl bg-primary p-4 text-primary-foreground">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Active shift</p>
              <p className="text-xl font-bold">{open.is_mine ? "Your shift" : `${open.shift.staff_name}'s shift`}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-foreground/15 px-2 py-1 text-xs font-semibold">
              <span className="size-2 animate-pulse rounded-full bg-success" aria-hidden />
              In progress
            </span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm opacity-90">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-4" aria-hidden />
              {open.shift.staff_name}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4" aria-hidden />
              Started {formatDateTime(open.shift.opened_at)}
            </span>
          </div>
          {closingForOthers && (
            <p className="text-sm opacity-90">You are closing this shift on behalf of {open.shift.staff_name}.</p>
          )}
          {!canClose && (
            <p className="text-sm opacity-90">
              Only {open.shift.staff_name} can close this shift. It must be closed before a new one can start.
            </p>
          )}
        </div>
      )}

      {open && canClose && <ReconcileForm shiftId={open.shift.id} items={open.items} />}

      <section aria-labelledby="recent" className="flex flex-col gap-3">
        <SectionHeader id="recent" title={isStaff ? "Your recent shifts" : "Recent shifts"} />
        <ul className="flex flex-col gap-3">
          {shifts.map((s) => {
            const variance = Number(s.variance);
            return (
              <li key={s.id}>
                <Link href={`/shifts/${s.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                  <Card
                    className={cn(
                      "gap-0 border-l-4 py-0 transition-colors hover:bg-muted/50",
                      s.status === "FLAGGED" ? "border-l-destructive" : "border-l-success",
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{s.staff_name}</p>
                        <p className="text-sm text-muted-foreground">{formatDateTime(s.closed_at ?? s.opened_at)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col items-end gap-1">
                          <ShiftStatusBadge status={s.status} reviewed={Boolean(s.reviewed_at)} />
                          <p className="text-sm tabular-nums">
                            <span className="text-muted-foreground">
                              {formatGhs(Number(s.actual_cash) + Number(s.actual_momo_card))} ·{" "}
                            </span>
                            <VarianceText value={variance} />
                          </p>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                      </div>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
        {shifts.length === 0 && <p className="text-muted-foreground">No closed shifts yet.</p>}
      </section>
    </div>
  );
}
