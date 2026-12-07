import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { AdjustForm } from "./adjust-form";

export default async function AdjustPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("items").select("id, name, unit, store_qty, bar_qty").order("name");
  const items = (data ?? []).map((i) => ({
    id: i.id as string,
    name: i.name as string,
    unit: i.unit as string,
    store_qty: Number(i.store_qty),
    bar_qty: Number(i.bar_qty),
  }));

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Correct a stock count</CardTitle>
        <CardDescription>
          History is never edited. Corrections are logged with your name and reason. Bar stock cannot be adjusted
          while a shift is open.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AdjustForm items={items} />
      </CardContent>
    </Card>
  );
}
