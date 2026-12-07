"use client";

import { useActionState, useRef, useState } from "react";
import { recordPurchase } from "@/lib/actions/inventory";
import type { FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/form-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { createClient } from "@/lib/supabase/client";
import { resizeImage } from "@/lib/image";

type Option = { id: string; name: string; unit: string };
const initial: FormState = { ok: false };

export function PurchaseForm({ items }: { items: Option[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [receiptPath, setReceiptPath] = useState("");
  const [uploadState, setUploadState] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [uploadError, setUploadError] = useState("");

  const [state, action, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await recordPurchase(prev, formData);
      if (result.ok) {
        formRef.current?.reset();
        setReceiptPath("");
        setUploadState("idle");
      }
      return result;
    },
    initial,
  );

  async function onReceipt(file: File | undefined) {
    setReceiptPath("");
    setUploadError("");
    if (!file) return setUploadState("idle");
    setUploadState("uploading");
    try {
      // Shrink phone photos first: saves mobile data and stays under the 8 MB bucket limit.
      const blob = await resizeImage(file, 1600);
      const now = new Date();
      const path = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("receipts").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      setReceiptPath(path);
      setUploadState("done");
    } catch {
      setUploadState("error");
      setUploadError("Could not upload the photo. Check your connection and try again.");
    }
  }

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="item_id">Item</Label>
        <NativeSelect id="item_id" name="item_id" required defaultValue="">
          <option value="" disabled>
            Choose item…
          </option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} (per {i.unit})
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="quantity">Quantity received</Label>
          <Input id="quantity" name="quantity" type="number" inputMode="decimal" step="0.01" min="0.01" className="h-12 text-lg" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="unit_cost">Cost per unit (GHS)</Label>
          <Input id="unit_cost" name="unit_cost" type="number" inputMode="decimal" step="0.01" min="0" className="h-12 text-lg" required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="supplier">Supplier (optional)</Label>
        <Input id="supplier" name="supplier" autoComplete="off" className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="receipt">Receipt photo (optional)</Label>
        <Input
          id="receipt"
          type="file"
          accept="image/*"
          capture="environment"
          className="h-auto py-2"
          onChange={(e) => onReceipt(e.target.files?.[0])}
        />
        <input type="hidden" name="receipt_path" value={receiptPath} />
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {uploadState === "uploading" && "Uploading photo…"}
          {uploadState === "done" && "Photo attached."}
          {uploadState === "error" && <span className="text-destructive">{uploadError}</span>}
        </p>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending || uploadState === "uploading"}>
        {pending ? "Saving…" : "Record purchase"}
      </Button>
      <FormStatus state={state} />
    </form>
  );
}
