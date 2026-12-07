"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/actions/users";

const STOCK = ["SYSADMIN", "ADMIN", "MANAGER"] as const;
const OWNERS = ["SYSADMIN", "ADMIN"] as const;

const money = z.coerce.number().min(0).max(99_999_999);
const qty = z.coerce.number().positive("Quantity must be more than zero").max(99_999_999);
const RECEIPT_PATH = /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic)$/;

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

function fail(error: { message: string } | string): FormState {
  return { ok: false, error: typeof error === "string" ? error : error.message };
}

export async function recordPurchase(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(STOCK);
  const parsed = z
    .object({
      item_id: z.uuid("Choose an item"),
      quantity: qty,
      unit_cost: money,
      supplier: text(120),
      receipt_path: z
        .string()
        .optional()
        .transform((v) => v || undefined)
        .refine((v) => v === undefined || RECEIPT_PATH.test(v), "Invalid receipt upload"),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_purchase", {
    p_item_id: v.item_id,
    p_quantity: v.quantity,
    p_unit_cost: v.unit_cost,
    p_supplier: v.supplier ?? null,
    p_receipt_url: v.receipt_path ?? null,
  });
  if (error) return fail(error);

  revalidatePath("/inventory", "layout");
  return { ok: true, message: "Stock received and recorded." };
}

export async function transferStock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(STOCK);
  const parsed = z
    .object({
      item_id: z.uuid("Choose an item"),
      destination: z.enum(["BAR", "KITCHEN"]),
      quantity: qty,
      received_by_name: text(80),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_stock", {
    p_item_id: v.item_id,
    p_destination: v.destination,
    p_quantity: v.quantity,
    p_received_by_name: v.received_by_name ?? null,
  });
  if (error) return fail(error);

  revalidatePath("/inventory", "layout");
  revalidatePath("/shifts");
  return { ok: true, message: `Sent to the ${v.destination.toLowerCase()}.` };
}

export async function adjustStock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(STOCK);
  const parsed = z
    .object({
      item_id: z.uuid("Choose an item"),
      location: z.enum(["STORE", "BAR"]),
      delta: z.coerce
        .number()
        .refine((n) => n !== 0, "Enter a change other than zero")
        .refine((n) => Math.abs(n) <= 99_999_999, "Too large"),
      reason: z.string().trim().min(5, "Explain why (at least 5 characters)").max(300),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_item_id: v.item_id,
    p_location: v.location,
    p_delta: v.delta,
    p_reason: v.reason,
  });
  if (error) return fail(error);

  revalidatePath("/inventory", "layout");
  return { ok: true, message: "Adjustment recorded in the audit log." };
}

export async function saveItem(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(OWNERS);
  const parsed = z
    .object({
      id: z.string().optional().transform((v) => v || null),
      name: z.string().trim().min(2, "Enter an item name").max(80),
      category: z.enum(["BAR_DRINK", "KITCHEN_RAW", "GENERAL"]),
      unit: z.string().trim().min(1, "Enter a unit, e.g. bottle").max(20),
      cost_price: money,
      selling_price: z
        .string()
        .optional()
        .transform((v) => (v && v.trim() !== "" ? Number(v) : null))
        .refine((n) => n === null || (Number.isFinite(n) && n >= 0), "Selling price must be 0 or more"),
      reorder_level: z.coerce.number().int().min(0).max(100000),
      is_active: z.string().optional().transform((v) => v === "on"),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  if (v.id && !z.uuid().safeParse(v.id).success) return fail("Invalid item");

  const supabase = await createClient();
  const { error } = await supabase.rpc("upsert_item", {
    p_id: v.id,
    p_name: v.name,
    p_category: v.category,
    p_unit: v.unit,
    p_cost_price: v.cost_price,
    p_selling_price: v.selling_price,
    p_reorder_level: v.reorder_level,
    p_is_active: v.id ? v.is_active : true,
  });
  if (error) return fail(error);

  revalidatePath("/inventory", "layout");
  return { ok: true, message: v.id ? "Item saved." : "Item added." };
}
