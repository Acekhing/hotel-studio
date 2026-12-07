import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { formatGhs } from "@/lib/calculations";
import { createClient } from "@/lib/supabase/server";
import { ItemForm, type ItemFormValues } from "./item-form";

export default async function ItemsPage() {
  await requireProfile(["SYSADMIN", "ADMIN"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("items")
    .select("id, name, category, unit, cost_price, selling_price, reorder_level, is_active")
    .order("name");
  const items = (data ?? []).map((i) => ({
    ...i,
    cost_price: Number(i.cost_price),
    selling_price: i.selling_price === null ? null : Number(i.selling_price),
  })) as (ItemFormValues & { id: string })[];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Items &amp; prices</h1>

      <Card>
        <CardHeader>
          <CardTitle>Add item</CardTitle>
        </CardHeader>
        <CardContent>
          <ItemForm />
        </CardContent>
      </Card>

      <section aria-label="Items" className="space-y-2">
        {items.map((i) => (
          <Card key={i.id}>
            <CardContent className="py-3">
              <details>
                <summary className="flex cursor-pointer items-center justify-between gap-3">
                  <span className="font-medium">
                    {i.name}
                    {!i.is_active && <span className="ml-2 text-xs text-muted-foreground">inactive</span>}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    cost {formatGhs(i.cost_price)}
                    {i.selling_price !== null && ` · sell ${formatGhs(i.selling_price)}`}
                  </span>
                </summary>
                <div className="mt-4">
                  <ItemForm item={i} />
                </div>
              </details>
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
