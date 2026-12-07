"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/actions/users";
import type { ShiftSummary } from "@/types/database";

const money = z.coerce.number().min(0, "Amounts cannot be negative").max(99_999_999);

export async function openShift(): Promise<FormState> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("open_shift");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/shifts");
  return { ok: true };
}

const closeSchema = z.object({
  shift_id: z.uuid(),
  counts: z
    .string()
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid counts" });
        return z.NEVER;
      }
    })
    .pipe(z.array(z.object({ item_id: z.uuid(), closing_qty: z.number().min(0).max(99_999_999) })).min(1, "Count at least one item")),
  cash: money,
  momo: money,
  notes: z.string().trim().max(500).optional(),
});

export async function closeShift(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile();
  const parsed = closeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("close_shift", {
      p_shift_id: v.shift_id,
      p_counts: v.counts,
      p_cash: v.cash,
      p_momo: v.momo,
      p_notes: v.notes || null,
    })
    .single<ShiftSummary>();
  if (error) return { ok: false, error: error.message };

  revalidatePath("/shifts");
  revalidatePath("/dashboard");
  redirect(`/shifts/${data.id}`);
}

export async function reviewShift(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(["SYSADMIN", "ADMIN", "MANAGER"]);
  const parsed = z
    .object({ shift_id: z.uuid(), note: z.string().trim().max(500).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Invalid request" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_shift", {
    p_shift_id: parsed.data.shift_id,
    p_note: parsed.data.note || null,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath(`/shifts/${parsed.data.shift_id}`);
  revalidatePath("/shifts");
  revalidatePath("/dashboard");
  return { ok: true, message: "Shift signed off." };
}
