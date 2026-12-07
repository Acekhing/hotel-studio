"use client";

import { useActionState, useMemo, useState } from "react";
import { transferStock } from "@/lib/actions/inventory";
import type { FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/form-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { formatQty } from "@/lib/format";

type Option = { id: string; name: string; unit: string; store_qty: number; sellable: boolean };
const initial: FormState = { ok: false };

export function TransferForm({ items }: { items: Option[] }) {
  const [destination, setDestination] = useState<"BAR" | "KITCHEN">("BAR");
  const [state, action, pending] = useActionState(transferStock, initial);
  const options = useMemo(
    () => items.filter((i) => (destination === "BAR" ? i.sellable : true)),
    [items, destination],
  );

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="destination">Send to</Label>
        <NativeSelect
          id="destination"
          name="destination"
          value={destination}
          onChange={(e) => setDestination(e.target.value as "BAR" | "KITCHEN")}
        >
          <option value="BAR">Bar</option>
          <option value="KITCHEN">Kitchen</option>
        </NativeSelect>
      </div>
      <div className="space-y-2">
        <Label htmlFor="item_id">Item</Label>
        <NativeSelect id="item_id" name="item_id" key={destination} required defaultValue="">
          <option value="" disabled>
            Choose item…
          </option>
          {options.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} — {formatQty(i.store_qty)} {i.unit} in store
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="space-y-2">
        <Label htmlFor="quantity">Quantity</Label>
        <Input id="quantity" name="quantity" type="number" inputMode="decimal" step="0.01" min="0.01" className="h-12 text-lg" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="received_by_name">Received by</Label>
        <Input id="received_by_name" name="received_by_name" autoComplete="off" placeholder="Name of person collecting" className="h-11" required />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Send out"}
      </Button>
      <FormStatus state={state} />
    </form>
  );
}
