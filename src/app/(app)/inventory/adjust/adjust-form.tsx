"use client";

import { useActionState } from "react";
import { adjustStock } from "@/lib/actions/inventory";
import type { FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/form-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatQty } from "@/lib/format";

type Option = { id: string; name: string; unit: string; store_qty: number; bar_qty: number };
const initial: FormState = { ok: false };

export function AdjustForm({ items }: { items: Option[] }) {
  const [state, action, pending] = useActionState(adjustStock, initial);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="item_id">Item</Label>
        <NativeSelect id="item_id" name="item_id" required defaultValue="">
          <option value="" disabled>
            Choose item…
          </option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} — store {formatQty(i.store_qty)}, bar {formatQty(i.bar_qty)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="location">Where</Label>
          <NativeSelect id="location" name="location" defaultValue="STORE">
            <option value="STORE">Store</option>
            <option value="BAR">Bar</option>
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="delta">Change (+ / −)</Label>
          <Input id="delta" name="delta" type="number" inputMode="decimal" step="0.01" placeholder="-2 or 5" className="h-11 text-lg" required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="reason">Reason (required)</Label>
        <Textarea id="reason" name="reason" minLength={5} maxLength={300} rows={3} placeholder="e.g. 2 crates broken on delivery" required />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Record adjustment"}
      </Button>
      <FormStatus state={state} />
    </form>
  );
}
