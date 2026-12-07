import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ShiftStatusBadge, VarianceText } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireProfile } from "@/lib/auth";
import { formatGhs } from "@/lib/calculations";
import { formatDateTime, formatQty } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ShiftDetail } from "@/types/database";
import { ReviewForm } from "./review-form";

export default async function ShiftDetailPage({ params }: PageProps<"/shifts/[id]">) {
  const { id } = await params;
  const me = await requireProfile();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_shift_detail", { p_shift_id: id });
  if (error || !data) notFound();
  const { shift, items } = data as ShiftDetail;
  if (shift.status === "OPEN") notFound();

  // Only managers sign off. Owners and SysAdmins can view the shift but not sign it off.
  const canReview = me.role === "MANAGER" && !shift.reviewed_at && shift.staff_id !== me.id;

  return (
    <div className="space-y-6">
      <Link href="/shifts" className="text-sm text-primary underline">
        ← All shifts
      </Link>

      <Card className={shift.status === "FLAGGED" ? "ring-2 ring-destructive" : undefined}>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle>{shift.staff_name}</CardTitle>
              <CardDescription>
                {formatDateTime(shift.opened_at)} to {shift.closed_at ? formatDateTime(shift.closed_at) : "…"}
              </CardDescription>
            </div>
            <ShiftStatusBadge status={shift.status} reviewed={Boolean(shift.reviewed_at)} />
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Expected sales" value={formatGhs(Number(shift.expected_revenue))} />
          <Stat label="Cash" value={formatGhs(Number(shift.actual_cash))} />
          <Stat label="MoMo / card" value={formatGhs(Number(shift.actual_momo_card))} />
          <div>
            <p className="text-xs text-muted-foreground">Difference</p>
            <p className="text-xl">
              <VarianceText value={Number(shift.variance)} />
            </p>
          </div>
          {shift.notes && (
            <p className="col-span-full text-sm">
              <span className="text-muted-foreground">Staff note: </span>
              {shift.notes}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stock count</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Opening</TableHead>
                <TableHead className="text-right">Added</TableHead>
                <TableHead className="text-right">Closing</TableHead>
                <TableHead className="text-right">Sold</TableHead>
                <TableHead className="text-right">Expected</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.item_id}>
                  <TableCell>{i.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatQty(i.opening_qty)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatQty(i.added_qty)}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.closing_qty === null ? "—" : formatQty(i.closing_qty)}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{i.sold_qty === null ? "—" : formatQty(i.sold_qty)}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.expected_amount === null ? "—" : formatGhs(Number(i.expected_amount))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {shift.reviewed_at && (
        <Card>
          <CardHeader>
            <CardTitle>Signed off</CardTitle>
            <CardDescription>
              By {shift.reviewed_by_name ?? "a manager"} on {formatDateTime(shift.reviewed_at)}
            </CardDescription>
          </CardHeader>
          {shift.review_note && <CardContent className="text-sm">“{shift.review_note}”</CardContent>}
        </Card>
      )}

      {canReview && (
        <Card>
          <CardHeader>
            <CardTitle>Manager sign-off</CardTitle>
            <CardDescription>You cannot sign off a shift you ran yourself.</CardDescription>
          </CardHeader>
          <CardContent>
            <ReviewForm shiftId={shift.id} flagged={shift.status === "FLAGGED"} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
