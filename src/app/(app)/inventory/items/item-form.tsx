"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveItem } from "@/lib/actions/inventory";
import type { FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/form-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { ItemCategory } from "@/types/database";

export type ItemFormValues = {
  id?: string;
  name: string;
  category: ItemCategory;
  unit: string;
  cost_price: number;
  selling_price: number | null;
  reorder_level: number;
  is_active: boolean;
};

const initial: FormState = { ok: false };

export function ItemForm({ item }: { item?: ItemFormValues }) {
  const [state, action, pending] = useActionState(saveItem, initial);
  const key = item?.id ?? "new";
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && !item) formRef.current?.reset();
  }, [state, item]);

  return (
    <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
      {item?.id && <input type="hidden" name="id" value={item.id} />}
      <div className="space-y-1 sm:col-span-2">
        <Label htmlFor={`name-${key}`}>Name</Label>
        <Input id={`name-${key}`} name="name" defaultValue={item?.name} className="h-11" required />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`cat-${key}`}>Category</Label>
        <NativeSelect id={`cat-${key}`} name="category" defaultValue={item?.category ?? "BAR_DRINK"}>
          <option value="BAR_DRINK">Bar drink</option>
          <option value="KITCHEN_RAW">Kitchen raw material</option>
          <option value="GENERAL">General</option>
        </NativeSelect>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`unit-${key}`}>Unit</Label>
        <Input id={`unit-${key}`} name="unit" defaultValue={item?.unit} placeholder="bottle, kg, bag…" className="h-11" required />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`cost-${key}`}>Cost price (GHS)</Label>
        <Input id={`cost-${key}`} name="cost_price" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={item?.cost_price ?? 0} className="h-11" required />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`sell-${key}`}>Selling price (GHS, bar items)</Label>
        <Input id={`sell-${key}`} name="selling_price" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={item?.selling_price ?? ""} className="h-11" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`reorder-${key}`}>Low-stock alert at</Label>
        <Input id={`reorder-${key}`} name="reorder_level" type="number" inputMode="numeric" step="1" min="0" defaultValue={item?.reorder_level ?? 5} className="h-11" required />
      </div>
      {item?.id && (
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="is_active" defaultChecked={item.is_active} className="size-5" />
          Active
        </label>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
          {pending ? "Saving…" : item?.id ? "Save changes" : "Add item"}
        </Button>
        <FormStatus state={state} />
      </div>
    </form>
  );
}
