import { NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { smsHookEnv } from "@/lib/env";
import { HubtelError, otpMessage, sendSms } from "@/lib/hubtel";
import { fromSupabasePhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Supabase Auth "Send SMS" hook. Supabase generates the OTP; we only deliver it via Hubtel.
// Docs: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
const payloadSchema = z.object({
  user: z.object({ phone: z.string().min(5) }),
  sms: z.object({ otp: z.string().regex(/^\d{6}$/) }),
});

const hookError = (httpCode: number, message: string) =>
  NextResponse.json({ error: { http_code: httpCode, message } }, { status: httpCode });

export async function POST(request: Request) {
  const raw = await request.text();

  // 1. Only Supabase (holder of the hook secret) may call this.
  let event: unknown;
  try {
    const secret = smsHookEnv().SUPABASE_SEND_SMS_HOOK_SECRET.replace("v1,whsec_", "");
    event = new Webhook(secret).verify(raw, Object.fromEntries(request.headers));
  } catch {
    return hookError(401, "Invalid signature");
  }

  const parsed = payloadSchema.safeParse(event);
  if (!parsed.success) return hookError(400, "Malformed hook payload");
  const { user, sms } = parsed.data;
  const phone = fromSupabasePhone(user.phone);

  // 2. Last line of defence: never text a number that is not a provisioned, active user.
  //    (Also saves Hubtel credit if someone hits Supabase Auth directly.)
  const { data: profile, error } = await createAdminClient()
    .from("users")
    .select("id, is_active")
    .eq("phone", phone)
    .maybeSingle();
  if (error) {
    console.error("send-sms: profile lookup failed", error.message);
    return hookError(500, "Could not send the code. Try again shortly.");
  }
  if (!profile?.is_active) return hookError(403, "This number is not allowed to sign in");

  // 3. Deliver. Never log the OTP or the message body.
  try {
    await sendSms(phone, otpMessage(sms.otp));
  } catch (e) {
    console.error("send-sms: Hubtel delivery failed", e instanceof HubtelError ? e.message : "unknown");
    return hookError(502, "Could not send the SMS. Try again shortly.");
  }
  return NextResponse.json({});
}
