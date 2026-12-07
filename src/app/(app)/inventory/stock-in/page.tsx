import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { PurchaseForm } from "./purchase-form";

export default async function StockInPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("items").select("id, name, unit").eq("is_active", true).order("name");

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Receive stock</CardTitle>
        <CardDescription>Goods arriving from a supplier. This adds to the main store.</CardDescription>
      </CardHeader>
      <CardContent>
        <PurchaseForm items={data ?? []} />
      </CardContent>
    </Card>
  );
}
