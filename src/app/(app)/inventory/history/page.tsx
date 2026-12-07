import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime, formatQty } from "@/lib/format";
import { formatGhs } from "@/lib/calculations";
import { createClient } from "@/lib/supabase/server";

type Joined<T> = T | T[] | null;
const one = <T,>(v: Joined<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

type Purchase = {
  id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  supplier: string | null;
  receipt_url: string | null;
  created_at: string;
  items: Joined<{ name: string; unit: string }>;
  recorder: Joined<{ name: string }>;
};
type Transfer = {
  id: string;
  destination: string;
  quantity: number;
  unit_cost_snapshot: number;
  received_by_name: string | null;
  created_at: string;
  items: Joined<{ name: string; unit: string }>;
  issuer: Joined<{ name: string }>;
};
type Adjustment = {
  id: string;
  location: string;
  delta: number;
  qty_before: number;
  qty_after: number;
  reason: string;
  created_at: string;
  items: Joined<{ name: string; unit: string }>;
  adjuster: Joined<{ name: string }>;
};

export default async function HistoryPage() {
  const supabase = await createClient();
  const [purchases, transfers, adjustments] = await Promise.all([
    supabase
      .from("stock_purchases")
      .select("id, quantity, unit_cost, total_cost, supplier, receipt_url, created_at, items(name, unit), recorder:users!recorded_by(name)")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("stock_transfers")
      .select("id, destination, quantity, unit_cost_snapshot, received_by_name, created_at, items(name, unit), issuer:users!issued_by(name)")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("stock_adjustments")
      .select("id, location, delta, qty_before, qty_after, reason, created_at, items(name, unit), adjuster:users!adjusted_by(name)")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const purchaseRows = (purchases.data ?? []) as unknown as Purchase[];
  const receiptPaths = purchaseRows.map((p) => p.receipt_url).filter((p): p is string => Boolean(p));
  const signed = receiptPaths.length
    ? (await supabase.storage.from("receipts").createSignedUrls(receiptPaths, 600)).data ?? []
    : [];
  const receiptUrl = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">History</h1>

      <Card>
        <CardHeader>
          <CardTitle>Purchases (stock in)</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {purchaseRows.map((p) => {
              const item = one(p.items);
              const link = p.receipt_url ? receiptUrl.get(p.receipt_url) : undefined;
              return (
                <li key={p.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">
                      +{formatQty(p.quantity)} {item?.unit} {item?.name}
                    </p>
                    <p className="text-muted-foreground">
                      {formatGhs(Number(p.unit_cost))} each · {p.supplier ?? "no supplier"} · {one(p.recorder)?.name ?? "—"}
                    </p>
                    {link && (
                      <a href={link} target="_blank" rel="noreferrer" className="text-primary underline">
                        View receipt
                      </a>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums">{formatGhs(Number(p.total_cost))}</p>
                    <p className="text-muted-foreground">{formatDateTime(p.created_at)}</p>
                  </div>
                </li>
              );
            })}
            {purchaseRows.length === 0 && <li className="py-2 text-sm text-muted-foreground">Nothing yet.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sent out (store to bar / kitchen)</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {((transfers.data ?? []) as unknown as Transfer[]).map((t) => {
              const item = one(t.items);
              return (
                <li key={t.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">
                      {formatQty(t.quantity)} {item?.unit} {item?.name} → {t.destination.toLowerCase()}
                    </p>
                    <p className="text-muted-foreground">
                      to {t.received_by_name ?? "—"} · issued by {one(t.issuer)?.name ?? "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums">{formatGhs(Number(t.quantity) * Number(t.unit_cost_snapshot))}</p>
                    <p className="text-muted-foreground">{formatDateTime(t.created_at)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Adjustments</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {((adjustments.data ?? []) as unknown as Adjustment[]).map((a) => {
              const item = one(a.items);
              return (
                <li key={a.id} className="py-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <p className="font-medium">
                      {item?.name} ({a.location.toLowerCase()}): {formatQty(a.qty_before)} → {formatQty(a.qty_after)}
                    </p>
                    <p className="text-muted-foreground">{formatDateTime(a.created_at)}</p>
                  </div>
                  <p className="text-muted-foreground">
                    “{a.reason}” — {one(a.adjuster)?.name ?? "—"}
                  </p>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
