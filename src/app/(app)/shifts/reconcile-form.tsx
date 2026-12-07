"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Lock } from "lucide-react";
import { closeShift } from "@/lib/actions/shifts";
import type { FormState } from "@/lib/actions/users";
import { FormStatus } from "@/components/form-status";
import { MoneyInput, StepHeading, Stepper } from "@/components/kit";
import { varianceTone } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import {
  availableQty,
  expectedAmount,
  formatGhs,
  isClosingCountValid,
  reconcile,
  soldQty,
  type ShiftLine,
} from "@/lib/calculations";
import { formatQty } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OpenShift } from "@/types/database";

const initial: FormState = { ok: false };

export function ReconcileForm({ shiftId, items }: { shiftId: string; items: OpenShift["items"] }) {
  const [state, action, pending] = useActionState(closeShift, initial);
  // Every count must be entered explicitly. No defaults, so an uncounted item can never close as zero sold.
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [cash, setCash] = useState("");
  const [momo, setMomo] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Staff do a blind count (no opening/added numbers). Managers/owners see them and a live preview.
  const showStock = items.length > 0 && items[0].opening_qty !== undefined;

  const allCounted = items.every((i) => counts[i.item_id] !== undefined && counts[i.item_id] !== "");
  const countsPayload = items.map((i) => ({ item_id: i.item_id, closing_qty: Number(counts[i.item_id] ?? 0) }));
  const declared = Number(cash || 0) + Number(momo || 0);

  const preview = useMemo(() => {
    if (!showStock || !allCounted) return null;
    const lines: ShiftLine[] = [];
    for (const i of items) {
      const line = {
        openingQty: i.opening_qty ?? 0,
        addedQty: i.added_qty ?? 0,
        closingQty: Number(counts[i.item_id]),
        sellingPrice: i.selling_price,
      };
      if (!isClosingCountValid(line)) return null;
      lines.push(line);
    }
    return reconcile(lines, Number(cash || 0), Number(momo || 0));
  }, [showStock, allCounted, items, counts, cash, momo]);

  useEffect(() => {
    if (pending) dialogRef.current?.close();
  }, [pending]);

  const setCount = (id: string, value: string) => setCounts((c) => ({ ...c, [id]: value }));
  const ready = allCounted && cash !== "" && momo !== "" && (!showStock || preview !== null);

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="shift_id" value={shiftId} />
      <input type="hidden" name="counts" value={JSON.stringify(countsPayload)} />

      <section aria-labelledby="count-heading" className="flex flex-col gap-3">
        <StepHeading
          n={1}
          id="count-heading"
          title="Count what is left"
          desc="Count every item physically. Enter 0 if none is left."
        />
        <Card className="gap-0 py-0">
          <ul className="divide-y divide-border">
            {items.map((i) => {
              const raw = counts[i.item_id] ?? "";
              const available = availableQty(i.opening_qty ?? 0, i.added_qty ?? 0);
              const line = { openingQty: i.opening_qty ?? 0, addedQty: i.added_qty ?? 0, closingQty: Number(raw) };
              const invalid = showStock && raw !== "" && !isClosingCountValid(line);
              const sold = showStock && raw !== "" && !invalid ? soldQty(line) : null;
              return (
                <li key={i.item_id} className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label htmlFor={`c-${i.item_id}`} className="block truncate font-medium">
                        {i.name}
                      </label>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {showStock ? (
                          <>
                            Open {formatQty(i.opening_qty ?? 0)} + Added {formatQty(i.added_qty ?? 0)} ={" "}
                            <span className="font-semibold text-foreground">{formatQty(available)}</span> ·{" "}
                          </>
                        ) : null}
                        {formatGhs(i.selling_price)}/{i.unit}
                      </p>
                      {sold !== null && (
                        <p className="text-xs tabular-nums">
                          <span className="text-muted-foreground">Sold </span>
                          <span className="font-semibold">{formatQty(sold)}</span>
                          <span className="text-muted-foreground"> · </span>
                          <span className="font-semibold">
                            {formatGhs(expectedAmount({ ...line, sellingPrice: i.selling_price }))}
                          </span>
                        </p>
                      )}
                    </div>
                    <div className="w-40 shrink-0">
                      <Stepper
                        id={`c-${i.item_id}`}
                        label={i.name}
                        value={raw}
                        onChange={(v) => setCount(i.item_id, v)}
                        invalid={invalid}
                      />
                    </div>
                  </div>
                  {invalid && (
                    <p role="alert" className="text-sm font-medium text-destructive">
                      Count cannot be more than {formatQty(available)}.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {preview && (
            <div className="flex items-center justify-between border-t border-border bg-muted px-4 py-3">
              <span className="text-sm font-medium text-muted-foreground">Expected sales</span>
              <span className="text-lg font-bold tabular-nums">{formatGhs(preview.expected)}</span>
            </div>
          )}
        </Card>
      </section>

      <section aria-labelledby="money-heading" className="flex flex-col gap-3">
        <StepHeading n={2} id="money-heading" title="Money collected" desc="Enter exactly what you collected this shift." />
        <Card className="gap-4 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput id="cash" name="cash" label="Cash" value={cash} onChange={setCash} />
            <MoneyInput id="momo" name="momo" label="MoMo / card" value={momo} onChange={setMomo} />
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
            <span className="text-sm font-medium text-muted-foreground">Total collected</span>
            <span className="text-lg font-bold tabular-nums">{formatGhs(declared)}</span>
          </div>
        </Card>
      </section>

      {preview && (
        <section aria-labelledby="variance-heading" className="flex flex-col gap-3">
          <StepHeading n={3} id="variance-heading" title="Difference" />
          <Card
            aria-live="polite"
            className={cn(
              "gap-2 border-2 p-4 ring-0",
              preview.variance < 0
                ? "border-destructive bg-destructive-soft"
                : preview.variance > 0
                  ? "border-warning bg-warning-soft"
                  : "border-success bg-success-soft",
            )}
          >
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Expected from stock sold</dt>
                <dd className="font-semibold tabular-nums">{formatGhs(preview.expected)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Cash + MoMo collected</dt>
                <dd className="font-semibold tabular-nums">{formatGhs(declared)}</dd>
              </div>
              <div className="mt-1 flex items-end justify-between gap-3 border-t border-foreground/10 pt-3">
                <dt className="font-semibold">Difference</dt>
                <dd className="text-right">
                  <span className={cn("block text-2xl font-bold tabular-nums", varianceTone(preview.variance))}>
                    {preview.variance > 0 ? "+" : ""}
                    {formatGhs(preview.variance)}
                  </span>
                  <span className={cn("text-xs font-semibold", varianceTone(preview.variance))}>
                    {preview.variance < 0 ? "Shortage: this shift will be flagged" : preview.variance > 0 ? "Over" : "Balanced"}
                  </span>
                </dd>
              </div>
            </dl>
          </Card>
        </section>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="notes" className="text-sm font-medium">
          Notes <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="notes"
          name="notes"
          maxLength={500}
          rows={3}
          placeholder="e.g. 2 bottles of Club broke during restock"
          className="w-full rounded-lg border border-input bg-card px-3 py-3 text-base leading-relaxed placeholder:text-muted-foreground/70 focus:border-foreground focus:ring-2 focus:ring-ring/15 focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={pending || !ready}
          onClick={() => dialogRef.current?.showModal()}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Lock className="size-5" aria-hidden />
          {pending ? "Submitting…" : "Submit and close shift"}
        </button>
        {!ready && <p className="text-center text-sm text-muted-foreground">Fill in every count and both amounts to submit.</p>}
        <FormStatus state={state} />
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="confirm-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-primary/50"
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex size-11 items-center justify-center rounded-full bg-warning-soft text-warning">
            <AlertTriangle className="size-6" aria-hidden />
          </div>
          <div className="flex flex-col gap-1">
            <h2 id="confirm-title" className="text-lg font-semibold">
              Close this shift?
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Counts and amounts are locked once submitted. Only a manager or owner can review it after.
            </p>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
            <span className="text-sm font-medium">{preview ? "Difference" : "Total collected"}</span>
            <span className={cn("font-bold tabular-nums", preview && varianceTone(preview.variance))}>
              {preview ? `${preview.variance > 0 ? "+" : ""}${formatGhs(preview.variance)}` : formatGhs(declared)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex h-12 items-center justify-center rounded-lg border border-border bg-card px-4 text-base font-semibold hover:bg-muted"
            >
              Go back
            </button>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
            >
              Submit
            </button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
