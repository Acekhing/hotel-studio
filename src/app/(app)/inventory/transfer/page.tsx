import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { TransferForm } from "./transfer-form";

export default async function TransferPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("items")
    .select("id, name, unit, store_qty, selling_price")
    .eq("is_active", true)
    .gt("store_qty", 0)
    .order("name");

  const items = (data ?? []).map((i) => ({
    id: i.id as string,
    name: i.name as string,
    unit: i.unit as string,
    store_qty: Number(i.store_qty),
    sellable: i.selling_price !== null,
  }));

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Send out of the store</CardTitle>
        <CardDescription>
          Bar: counts toward the open shift. Kitchen: logged as today&apos;s kitchen cost.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TransferForm items={items} />
      </CardContent>
    </Card>
  );
}
