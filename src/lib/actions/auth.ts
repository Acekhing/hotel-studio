"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getProfile, homeFor } from "@/lib/auth";
import { normalizeEmail } from "@/lib/email";
import { emailLoginEnabled } from "@/lib/env";
import { normalizeGhanaPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// `contact` is the normalized phone or email, echoed back so the code step knows where it was sent.
export type ActionResult = { ok: boolean; error?: string; contact?: string };

const phoneSchema = z.string().trim().min(1).max(30);
const codeSchema = z.string().trim().regex(/^\d{6}$/);
const EMAIL_OFF = "Email sign-in is turned off.";
const WRONG_CODE = "That code is wrong or has expired.";
const NOT_ACTIVE = "This account is not active. Ask your manager.";
const GENERIC_SEND_ERROR = "Could not send a code right now. Try again shortly.";
const RATE_LIMITED = "Too many requests. Wait a minute, then try again.";

/** Step 1 (phone): check the number is provisioned + active, then ask Supabase to text a code. */
export async function requestOtp(rawPhone: string): Promise<ActionResult> {
  const parsed = phoneSchema.safeParse(rawPhone);
  const phone = parsed.success ? normalizeGhanaPhone(parsed.data) : null;
  if (!phone) return { ok: false, error: "Enter a valid Ghana number, like 024 123 4567." };

  // Reject unknown / deactivated numbers BEFORE any SMS is sent (saves Hubtel credit).
  // The reply is identical either way so the form cannot be used to probe who has an account.
  const { data: profile } = await createAdminClient()
    .from("users")
    .select("id")
    .eq("phone", phone)
    .eq("is_active", true)
    .maybeSingle();
  if (!profile) return { ok: true, contact: phone };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  if (error) {
    console.error("requestOtp failed:", error.status, error.code);
    return { ok: false, error: error.status === 429 ? RATE_LIMITED : GENERIC_SEND_ERROR };
  }
  return { ok: true, contact: phone };
}

/** Step 2 (phone): verify the 6-digit code, then send the user to their role's home screen. */
export async function verifyOtp(rawPhone: string, rawCode: string): Promise<ActionResult> {
  const phone = normalizeGhanaPhone(rawPhone);
  const code = codeSchema.safeParse(rawCode);
  if (!phone || !code.success) return { ok: false, error: "Enter the 6-digit code from the SMS." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ phone, token: code.data, type: "sms" });
  if (error) return { ok: false, error: WRONG_CODE };
  return finishSignIn(supabase);
}

/** Step 1 (email, testing only): same rules as phone. Unknown emails get the same reply. */
export async function requestEmailOtp(rawEmail: string): Promise<ActionResult> {
  if (!emailLoginEnabled()) return { ok: false, error: EMAIL_OFF };
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, error: "Enter a valid email address." };

  const { data: profile } = await createAdminClient()
    .from("users")
    .select("id")
    .eq("email", email)
    .eq("is_active", true)
    .maybeSingle();
  if (!profile) return { ok: true, contact: email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (error) {
    console.error("requestEmailOtp failed:", error.status, error.code);
    return { ok: false, error: error.status === 429 ? RATE_LIMITED : GENERIC_SEND_ERROR };
  }
  return { ok: true, contact: email };
}

/** Step 2 (email, testing only). */
export async function verifyEmailOtp(rawEmail: string, rawCode: string): Promise<ActionResult> {
  if (!emailLoginEnabled()) return { ok: false, error: EMAIL_OFF };
  const email = normalizeEmail(rawEmail);
  const code = codeSchema.safeParse(rawCode);
  if (!email || !code.success) return { ok: false, error: "Enter the 6-digit code from the email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: "email" });
  if (error) return { ok: false, error: WRONG_CODE };
  return finishSignIn(supabase);
}

async function finishSignIn(supabase: Awaited<ReturnType<typeof createClient>>): Promise<ActionResult> {
  const profile = await getProfile();
  if (!profile) {
    await supabase.auth.signOut();
    return { ok: false, error: NOT_ACTIVE };
  }
  redirect(homeFor(profile.role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
